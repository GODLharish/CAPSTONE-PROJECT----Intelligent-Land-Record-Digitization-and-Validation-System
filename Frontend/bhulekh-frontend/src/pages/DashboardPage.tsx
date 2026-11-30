// ---------------------------------------------------------------------------
// DashboardPage.tsx — Simple dashboard placeholder
//
// Provides a landing page with quick navigation to the upload section.
// Other team members will expand this with analytics, review queue, etc.
// ---------------------------------------------------------------------------

import { Link } from "react-router-dom";
import { Upload, FileSearch, Shield } from "lucide-react";

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
      <p className="mt-1 text-sm text-gray-500">
        Welcome to Bhu Khata — Intelligent Land Record Digitization and
        Validation System.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link
          to="/upload"
          className="group flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-6
                     shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
        >
          <Upload className="h-8 w-8 text-blue-500 group-hover:scale-110 transition-transform" />
          <span className="text-sm font-semibold text-gray-700">
            Upload Document
          </span>
          <span className="text-xs text-gray-400 text-center">
            Upload scanned land records for AI extraction
          </span>
        </Link>

        <Link
          to="/review"
          className="group flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-6
                     shadow-sm transition-all hover:border-amber-300 hover:shadow-md"
        >
          <FileSearch className="h-8 w-8 text-amber-500 transition-transform group-hover:scale-110" />
          <span className="text-sm font-semibold text-gray-700">
            Review Queue
          </span>
          <span className="text-xs text-gray-400 text-center">
            Human verification for flagged records
          </span>
        </Link>

        <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-6 shadow-sm opacity-60">
          <Shield className="h-8 w-8 text-emerald-500" />
          <span className="text-sm font-semibold text-gray-700">
            Validation Rules
          </span>
          <span className="text-xs text-gray-400 text-center">
            Cadastral cross-validation results
          </span>
        </div>
      </div>
    </div>
  );
}
