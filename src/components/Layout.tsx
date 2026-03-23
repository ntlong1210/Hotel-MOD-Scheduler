import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { User } from 'firebase/auth';
import { HOD } from '../types';
import { logout } from '../firebase';
import { 
  LayoutDashboard, 
  Calendar as CalendarIcon, 
  Users, 
  Settings as SettingsIcon, 
  CheckSquare, 
  BarChart3, 
  UserCircle,
  LogOut,
  Menu,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LayoutProps {
  children: React.ReactNode;
  user: User;
  profile: HOD | null;
}

export default function Layout({ children, user, profile }: LayoutProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const location = useLocation();

  const navItems = [
    { name: 'Tổng quan', path: '/', icon: LayoutDashboard },
    { name: 'Lịch trực', path: '/calendar', icon: CalendarIcon },
    { name: 'Lịch của tôi', path: '/my-schedule', icon: UserCircle },
    { name: 'Thống kê', path: '/stats', icon: BarChart3 },
  ];

  if (profile?.role === 'super_admin' || profile?.role === 'unit_admin' || profile?.role === 'director') {
    navItems.push({ name: 'Phê duyệt', path: '/approvals', icon: CheckSquare });
  }

  if (profile?.role === 'super_admin' || profile?.role === 'unit_admin') {
    navItems.push({ name: 'Quản lý HODs', path: '/hods', icon: Users });
    navItems.push({ name: 'Cài đặt', path: '/settings', icon: SettingsIcon });
  }

  if (profile?.role === 'super_admin') {
    navItems.push({ name: 'Quản lý Đơn vị', path: '/units', icon: LayoutDashboard });
  }

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden bg-white border-b border-stone-200 p-4 flex items-center justify-between sticky top-0 z-50">
        <h1 className="text-xl font-serif italic text-stone-900">Hotel MOD</h1>
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2">
          {isMobileMenuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Sidebar / Mobile Menu */}
      <AnimatePresence>
        {(isMobileMenuOpen || window.innerWidth >= 768) && (
          <motion.aside
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            className={`fixed md:sticky top-0 left-0 h-screen w-64 bg-white border-r border-stone-200 z-40 flex flex-col transition-all duration-300 ${
              isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
            }`}
          >
            <div className="p-6 hidden md:block">
              <h1 className="text-2xl font-serif italic text-stone-900">Hotel MOD</h1>
              <p className="text-xs text-stone-500 uppercase tracking-widest mt-1">Scheduler</p>
            </div>

            <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                    isActive(item.path)
                      ? 'bg-stone-900 text-white shadow-lg shadow-stone-200'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  <item.icon size={20} />
                  <span className="font-medium">{item.name}</span>
                </Link>
              ))}
            </nav>

            <div className="p-4 border-t border-stone-100">
              <div className="flex items-center gap-3 px-4 py-3 mb-2">
                <img 
                  src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}`} 
                  alt="Avatar" 
                  className="w-8 h-8 rounded-full border border-stone-200"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-stone-900 truncate">{user.displayName}</p>
                  <p className="text-[10px] text-stone-500 truncate uppercase font-bold tracking-wider">
                    {profile?.role.replace('_', ' ')} {profile?.unitId !== 'system' && profile?.unitId !== 'pending' && `| ${profile?.unitId}`}
                  </p>
                </div>
              </div>
              <button
                onClick={logout}
                className="w-full flex items-center gap-3 px-4 py-3 text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              >
                <LogOut size={20} />
                <span className="font-medium">Đăng xuất</span>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 overflow-x-hidden">
        <div className="max-w-6xl mx-auto">
          {children}
        </div>
      </main>

      {/* Backdrop for mobile menu */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
    </div>
  );
}
