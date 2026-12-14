// Minimal in-memory Mongoose-shaped test doubles, not a MongoDB emulator.
export function fakeModels() {
  const db = { conversations: new Map(), messages: [], calls: [], failRead: false, failUpsert: false, failInsert: false, partialInsert: false, clock: 0, nextId: 0 };
  function query(rows, label) {
    let order, fields;
    return {
      sort(spec) { order = spec; db.calls.push([label, 'sort', spec]); return this; },
      select(spec) { fields = spec; db.calls.push([label, 'select', spec]); return this; },
      async lean() {
        db.calls.push([label, 'lean']);
        if (db.failRead) throw new Error('simulated database read failure');
        const project = row => {
          if (!row) return null;
          if (!fields) return {...row};
          return Object.fromEntries(Object.entries(fields).filter(([,value])=>value).map(([key])=>[key,row[key]]));
        };
        if (!Array.isArray(rows)) return project(rows);
        const result = [...rows];
        if (order) result.sort((a,b) => {
          for (const [key, direction] of Object.entries(order)) {
            if (a[key] < b[key]) return -direction;
            if (a[key] > b[key]) return direction;
          }
          return 0;
        });
        return result.map(project);
      }
    };
  }
  const Conversation = {
    find(filter) { db.calls.push(['Conversation.find',filter]); return query([...db.conversations.values()], 'Conversation'); },
    findById(id) { db.calls.push(['Conversation.findById',id]); return query(db.conversations.get(id), 'Conversation'); },
    async updateOne(filter, update, opts) {
      db.calls.push(['Conversation.updateOne',filter,update,opts]);
      if (db.failUpsert) throw new Error('simulated upsert error');
      const previous = db.conversations.get(filter._id);
      const now = new Date(++db.clock * 1000);
      db.conversations.set(filter._id, { ...(previous || { _id: filter._id, ...update.$setOnInsert, createdAt: now }), updatedAt: now });
    }
  };
  const Message = {
    find(filter) { db.calls.push(['Message.find',filter]); return query(db.messages.filter(row=>row.conversationId===filter.conversationId), 'Message'); },
    async insertMany(rows, opts) {
      db.calls.push(['Message.insertMany',rows,opts]);
      if (db.failInsert) throw new Error('simulated insert failure');
      const now = new Date(db.clock*1000);
      for (const row of rows) {
        db.messages.push({ ...row, _id: String(++db.nextId).padStart(8,'0'), createdAt: now, updatedAt: now });
        if (db.partialInsert) throw new Error('simulated failure after first message');
      }
    }
  };
  return { db, Conversation, Message };
}
