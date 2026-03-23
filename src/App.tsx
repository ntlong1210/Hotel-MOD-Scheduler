import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, getDocs, deleteDoc } from 'firebase/firestore';
import { auth, db, loginWithGoogle } from './firebase';
import { HOD } from './types';
import { Toaster } from 'react-hot-toast';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import HODManager from './components/HODManager';
import Settings from './components/Settings';
import Calendar from './components/Calendar';
import Approvals from './components/Approvals';
import Stats from './components/Stats';
import MySchedule from './components/MySchedule';
import UnitManager from './components/UnitManager';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [hodProfile, setHodProfile] = useState<HOD | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        const docRef = doc(db, 'hods', user.uid);
        let docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
          // Check if an HOD was pre-created by email
          const q = query(collection(db, 'hods'), where('email', '==', user.email));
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
          setHodProfile(docSnap.data() as HOD);
        }
      } else {
        setHodProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-stone-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-stone-800"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-stone-50 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center">
          <h1 className="text-3xl font-serif italic mb-6 text-stone-900">Hotel MOD Scheduler</h1>
          <p className="text-stone-600 mb-8">Vui lòng đăng nhập bằng tài khoản Google để tiếp tục.</p>
          <button
            onClick={loginWithGoogle}
            className="w-full bg-stone-900 text-white py-3 rounded-xl hover:bg-stone-800 transition-colors flex items-center justify-center gap-2"
          >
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
