import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, User, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, getDocs, deleteDoc, updateDoc } from 'firebase/firestore';
import { auth, db, loginWithGoogle } from './firebase';
import { HOD } from './types';
import { Toaster, toast } from 'react-hot-toast';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import HODManager from './components/HODManager';
import Settings from './components/Settings';
import Calendar from './components/Calendar';
import Approvals from './components/Approvals';
import Stats from './components/Stats';
import MySchedule from './components/MySchedule';
import UnitManager from './components/UnitManager';
import { LogIn } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [hodProfile, setHodProfile] = useState<HOD | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginData, setLoginData] = useState({ username: '', password: '' });
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        const docRef = doc(db, 'hods', user.uid);
        let docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
          // Check if an HOD was pre-created by email or username
          let q;
          if (user.email?.endsWith('@hotelmod.local')) {
            const username = user.email.split('@')[0];
            q = query(collection(db, 'hods'), where('username', '==', username));
          } else {
            q = query(collection(db, 'hods'), where('email', '==', user.email));
          }
          
          const querySnap = await getDocs(q);
          
          if (!querySnap.empty) {
            // Found a pre-created HOD, "claim" it by moving data to uid-based doc
            const preCreatedDoc = querySnap.docs[0];
            const data = preCreatedDoc.data() as HOD;
            const newProfile = { ...data, uid: user.uid };
            
            await setDoc(docRef, newProfile);
            // Delete the old random-id doc if it's not the same as uid
            if (preCreatedDoc.id !== user.uid) {
              await deleteDoc(doc(db, 'hods', preCreatedDoc.id));
            }
            setHodProfile(newProfile);
          } else {
            // New user, no pre-created HOD
            const isSuperAdmin = user.email === 'thinghiepvubep@gmail.com';
            const newHOD: HOD = {
              uid: user.uid,
              unitId: isSuperAdmin ? 'system' : 'pending',
              name: user.displayName || 'Anonymous',
              email: user.email || '',
              department: 'General',
              role: isSuperAdmin ? 'super_admin' : 'hod',
              isActive: true,
            };
            await setDoc(docRef, newHOD);
            setHodProfile(newHOD);
          }
        } else {
          const data = docSnap.data() as HOD;
          const isSuperAdmin = user.email === 'thinghiepvubep@gmail.com';
          
          // Force super_admin role if email matches, even for existing profiles
          if (isSuperAdmin && data.role !== 'super_admin') {
            const updatedProfile = { ...data, role: 'super_admin' as const, unitId: 'system' };
            await updateDoc(docRef, { role: 'super_admin', unitId: 'system' });
            setHodProfile(updatedProfile);
          } else {
            setHodProfile(data);
          }
        }
      } else {
        setHodProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    try {
      const email = `${loginData.username}@hotelmod.local`;
      await signInWithEmailAndPassword(auth, email, loginData.password);
      toast.success('Đăng nhập thành công');
    } catch (error) {
      toast.error('Tên đăng nhập hoặc mật khẩu không đúng');
      console.error(error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-stone-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-stone-800"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-stone-50 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-serif italic text-stone-900 mb-2">Hotel MOD</h1>
            <p className="text-stone-500 uppercase tracking-widest text-xs font-bold">Scheduler System</p>
          </div>

          <form onSubmit={handleUsernameLogin} className="space-y-4 mb-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Tên đăng nhập</label>
              <input 
                required
                type="text" 
                className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                value={loginData.username}
                onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
                placeholder="Nhập tên đăng nhập"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Mật khẩu</label>
              <input 
                required
                type="password" 
                className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                placeholder="••••••••"
              />
            </div>
            <button
              disabled={isLoggingIn}
              type="submit"
              className="w-full bg-stone-900 text-white py-3 rounded-xl hover:bg-stone-800 transition-all flex items-center justify-center gap-2 font-bold shadow-lg shadow-stone-200 disabled:opacity-50"
            >
              {isLoggingIn ? 'Đang đăng nhập...' : 'Đăng nhập'}
              {!isLoggingIn && <LogIn size={18} />}
            </button>
          </form>

          <div className="relative my-8">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-100"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-4 text-stone-400 font-bold tracking-widest">Hoặc</span>
            </div>
          </div>

          <button
            onClick={loginWithGoogle}
            className="w-full bg-white text-stone-700 border border-stone-200 py-3 rounded-xl hover:bg-stone-50 transition-all flex items-center justify-center gap-3 font-medium shadow-sm"
          >
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
            Đăng nhập với Google
          </button>
        </div>
      </div>
    );
  }

  if (hodProfile?.unitId === 'pending' && hodProfile?.role !== 'super_admin') {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-stone-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center">
          <h1 className="text-2xl font-serif italic mb-4 text-stone-900">Tài khoản chưa được phân đơn vị</h1>
          <p className="text-stone-600 mb-6">Vui lòng liên hệ quản trị viên để được gán vào đơn vị của bạn.</p>
          <button onClick={() => auth.signOut()} className="text-stone-500 underline">Đăng xuất</button>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <Toaster position="top-right" />
      <Layout user={user} profile={hodProfile}>
        <Routes>
          <Route path="/" element={<Dashboard profile={hodProfile} />} />
          <Route path="/calendar" element={<Calendar profile={hodProfile} />} />
          <Route path="/my-schedule" element={<MySchedule profile={hodProfile} />} />
          <Route path="/stats" element={<Stats profile={hodProfile} />} />
          
          {/* Admin & Director Routes */}
          {(hodProfile?.role === 'super_admin' || hodProfile?.role === 'unit_admin' || hodProfile?.role === 'director') && (
            <Route path="/approvals" element={<Approvals profile={hodProfile} />} />
          )}
          
          {/* Unit Admin & Super Admin Routes */}
          {(hodProfile?.role === 'super_admin' || hodProfile?.role === 'unit_admin') && (
            <>
              <Route path="/hods" element={<HODManager profile={hodProfile} />} />
              <Route path="/settings" element={<Settings profile={hodProfile} />} />
            </>
          )}

          {/* Super Admin Only Routes */}
          {hodProfile?.role === 'super_admin' && (
            <Route path="/units" element={<UnitManager />} />
          )}
          
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Layout>
    </Router>
  );
}
