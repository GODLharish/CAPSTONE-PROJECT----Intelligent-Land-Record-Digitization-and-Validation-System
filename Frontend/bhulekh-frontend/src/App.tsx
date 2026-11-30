// ---------------------------------------------------------------------------
// App.tsx — Root application component with routing
// ---------------------------------------------------------------------------

import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import UploadPage from "./pages/UploadPage";
import ExtractionReviewView from "./pages/ExtractionReviewView";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="upload" element={<UploadPage />} />
        <Route path="review" element={<ExtractionReviewView />} />
        <Route path="review/:documentId" element={<ExtractionReviewView />} />
      </Route>
    </Routes>
  );
}
