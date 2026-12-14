import PlansPage from "./pages/PlansPage.jsx";
import * as studyApi from "./api/studyApi.js";

export default function App() {
  return (
    <main className="container">
      <h1>StudyPilot</h1>
      <PlansPage api={studyApi} />
    </main>
  );
}
