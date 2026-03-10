import { Outlet, Link } from 'react-router-dom';
import { FolderKanban } from 'lucide-react';

export function AuthLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="p-4">
        <Link to="/" className="inline-flex items-center gap-2">
          <FolderKanban className="h-8 w-8 text-blue-600" />
          <span className="text-xl font-bold text-gray-900">OmegaBoard</span>
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>

      <footer className="p-4 text-center text-sm text-gray-500">
        &copy; {new Date().getFullYear()} OmegaBoard. All rights reserved.
      </footer>
    </div>
  );
}
