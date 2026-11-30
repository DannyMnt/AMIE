import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { UploadPage } from "@/pages/UploadPage";
import { ProcessingPage } from "@/pages/ProcessingPage";
import { SpeakerConfirmPage } from "@/pages/SpeakerConfirmPage";
import { ReviewPage } from "@/pages/ReviewPage";

function App() {
  return (
    <HashRouter>
      <div className="h-screen w-screen overflow-hidden">
        <Routes>
          <Route path="/" element={<Navigate to="/upload" replace />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/processing/:meetingId" element={<ProcessingPage />} />
          <Route path="/confirm-speakers/:meetingId" element={<SpeakerConfirmPage />} />
          <Route path="/review/:meetingId" element={<ReviewPage />} />
        </Routes>
      </div>
    </HashRouter>
  );
}

export default App;