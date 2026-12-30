import * as React from 'react';
import { Outlet } from 'react-router-dom';
import { MobileTopBar, Sidebar } from '@/components/layout/Sidebar';
import { TopNav } from '@/components/layout/TopNav';

export const AppLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-background text-ink-black">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-60">
        <MobileTopBar onOpenSidebar={() => setSidebarOpen(true)} />
        <TopNav />
        <main className="flex-1 w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
