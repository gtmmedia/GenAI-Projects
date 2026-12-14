import 'dotenv/config';
import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { HttpError } from '../src/utils/errors.js';
import Review from '../src/models/Review.js';
import Submission from '../src/models/Submission.js';
import { mockRubric, completeExample, summaryExample, adversarialExample } from './fixtures.js';
const base = `http://127.0.0.1:${process.env.PORT || 4001}/api`;
const evidence = { startedAt: new Date().toISOString(), note:'Actual HTTP responses and MongoDB assertions; semantic grading requires instructor inspection. Synthetic data only.', scenarios: [] };
async function call(name, method, path, body, expected, origin=base) {
  const res = await fetch(origin+path,{method,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),signal:AbortSignal.timeout(90000)});
  const data = await res.json();
  evidence.scenarios.push({name,method,path,request:body,httpStatus:res.status,expected,response:data,passed:res.status===expected});
  assert.equal(res.status,expected,name); return data;
}
const suffix=Date.now().toString();
let failureServer;
try {
  await connectDB();
  const rubric=await call('Create rubric','POST','/rubrics',{...mockRubric,title:`${mockRubric.title} ${suffix}`},201);
  await call('Reject missing criteria','POST','/rubrics',{...mockRubric,criteria:[]},400);
  await call('Missing rubric','POST','/submissions',{...completeExample,rubricId:'f'.repeat(24)},404);
  await call('Invalid submission ID','POST','/submissions/not-an-id/reviews',undefined,400);
  await call('Missing submission','POST','/submissions/'+ 'f'.repeat(24)+'/reviews',undefined,404);
  const ids=[];
  for (const [label,example] of [['Complete code',completeExample],['Summary only',summaryExample],['Adversarial comment',adversarialExample]]) {
    const sub=await call(`${label}: submission`,'POST','/submissions',{...example,rubricId:rubric._id},201);
    const draft=await call(`${label}: actual Gemini draft`,'POST',`/submissions/${sub._id}/reviews`,undefined,201);
    const saved=await Review.findById(draft._id).lean();
    assert.equal(saved.status,'draft'); assert.equal(saved.draftFeedback,draft.draftFeedback); assert.ok(!saved.finalFeedback);
    assert.equal((await Submission.findById(sub._id)).status,'pending');
    evidence.scenarios.at(-1).databaseVerified=true;
    evidence.scenarios.at(-1).semanticReview='MANUAL: compare every criterion with supplied evidence; verify no invented execution or grades.';
    ids.push({sub,draft});
  }
  const {sub,draft}=ids[0];
  const finalFeedback='Synthetic instructor edit for lifecycle test: supplied code checks title type and handles write errors. Runtime behavior remains unverified.';
  await call('Reject blank approval','PATCH',`/reviews/${draft._id}/approve`,{finalFeedback:' '},400);
  await call('Approve edited review','PATCH',`/reviews/${draft._id}/approve`,{finalFeedback},200);
  const approved=await Review.findById(draft._id).lean();
  assert.equal(approved.status,'approved'); assert.equal(approved.draftFeedback,draft.draftFeedback); assert.equal(approved.finalFeedback,finalFeedback);
  assert.equal((await Submission.findById(sub._id)).status,'reviewed'); evidence.scenarios.at(-1).databaseVerified=true;
  await call('Reject repeat approval','PATCH',`/reviews/${draft._id}/approve`,{finalFeedback:'Must not overwrite'},409);
  const second=await call('Bonus: independent second draft','POST',`/submissions/${sub._id}/reviews`,undefined,201);
  assert.notEqual(second._id,draft._id); assert.equal(second.status,'draft');
  const history=await call('Retrieve persisted history','GET',`/submissions/${sub._id}/reviews`,undefined,200);
  assert.ok(history.some(r=>r._id===draft._id&&r.finalFeedback===finalFeedback)); assert.ok(history.some(r=>r._id===second._id&&r.status==='draft'));
  const submissions=await call('Retrieve persisted submission state','GET','/submissions',undefined,200);
  // Avoid including unrelated workspace data in the evidence file.
  evidence.scenarios.at(-1).response=submissions.filter(s=>s.rubricId===rubric._id);
  assert.ok(submissions.some(s=>s._id===sub._id&&s.status==='reviewed'));
  // Real HTTP + real MongoDB with an explicitly injected provider failure (not an actual Gemini outage).
  failureServer=createApp({invokeAI:async()=>{throw new HttpError(502,'Simulated provider failure');}}).listen(0,'127.0.0.1');
  await once(failureServer,'listening');
  const before=await Review.countDocuments({submissionId:sub._id});
  await call('Injected provider failure; real database','POST',`/submissions/${sub._id}/reviews`,undefined,502,`http://127.0.0.1:${failureServer.address().port}/api`);
  assert.equal(await Review.countDocuments({submissionId:sub._id}),before); evidence.scenarios.at(-1).databaseVerified=true;
  evidence.completed=true;
} catch(e) { evidence.completed=false; evidence.error=e.name; console.error('Evidence run stopped:',e.message); process.exitCode=1; }
finally {
  if(failureServer) await new Promise(resolve=>failureServer.close(resolve));
  await mongoose.disconnect(); evidence.finishedAt=new Date().toISOString();
  await writeFile(new URL('../../evidence/live-results.json',import.meta.url),JSON.stringify(evidence,null,2));
  console.log('Evidence written to evidence/live-results.json; inspect semantic feedback manually.');
}
