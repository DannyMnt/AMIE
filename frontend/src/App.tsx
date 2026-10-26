import { HashRouter, Routes, Route, Navigate } from "react-router-dom"
import { Sidebar } from "@/components/Sidebar"
import { UploadPage } from "@/pages/UploadPage"
import { ProcessingPage } from "@/pages/ProcessingPage"
import { ReviewPage } from "@/pages/ReviewPage"

function App() {
  return (
    <HashRouter>
      <div className="flex h-screen w-screen bg-background">
        <Sidebar />
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/upload" replace />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/processing/:meetingId" element={<ProcessingPage />} />
            <Route path="/review/:meetingId" element={<ReviewPage />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}

export default App