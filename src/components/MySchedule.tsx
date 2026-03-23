import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, orderBy, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Duty, HOD, Leave, SwapRequest } from '../types';
import { format, parseISO, isAfter, startOfToday } from 'date-fns';
import { vi } from 'date-fns/locale';
import { CheckCircle2, XCircle, ArrowLeftRight, Plane, Calendar as CalendarIcon, Clock, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';

interface MyScheduleProps {
  profile: HOD | null;
}

export default function MySchedule({ profile }: MyScheduleProps) {
  const [myDuties, setMyDuties] = useState<Duty[]>([]);
  const [myLeaves, setMyLeaves] = useState<Leave[]>([]);
  const [hods, setHods] = useState<HOD[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [selectedDuty, setSelectedDuty] = useState<Duty | null>(null);

  // Form states
  const [swapTargetId, setSwapTargetId] = useState('');
  const [leaveData, setLeaveData] = useState({
    startDate: '',
    endDate: '',
    type: 'leave' as 'leave' | 'trip',
    reason: '',
  });

  useEffect(() => {
    if (!profile) return;

    const todayStr = format(startOfToday(), 'yyyy-MM-dd');
    
    // Fetch my duties
    const dutiesQuery = query(
      collection(db, 'duties'),
      where('hodId', '==', profile.uid),
      where('date', '>=', todayStr),
      orderBy('date', 'asc')
    );

    const unsubscribeDuties = onSnapshot(dutiesQuery, (snapshot) => {
      setMyDuties(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Duty)));
    });

    // Fetch my leaves
    const leavesQuery = query(
      collection(db, 'leaves'),
      where('hodId', '==', profile.uid),
      orderBy('startDate', 'desc')
    );

    const unsubscribeLeaves = onSnapshot(leavesQuery, (snapshot) => {
      setMyLeaves(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Leave)));
    });

    // Fetch other HODs for swap in the same unit
    const hodsQuery = query(collection(db, 'hods'), where('unitId', '==', profile.unitId), where('isActive', '==', true));
    const unsubscribeHods = onSnapshot(hodsQuery, (snapshot) => {
      setHods(snapshot.docs.map(doc => ({ ...doc.data() } as HOD)).filter(h => h.uid !== profile.uid));
      setLoading(false);
    });

    return () => {
      unsubscribeDuties();
      unsubscribeLeaves();
      unsubscribeHods();
    };
  }, [profile]);

  const handleConfirm = async (dutyId: string) => {
    try {
      await updateDoc(doc(db, 'duties', dutyId), { status: 'confirmed' });
      toast.success('Đã xác nhận lịch trực');
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  const handleReject = async (dutyId: string) => {
    if (window.confirm('Bạn có chắc chắn muốn từ chối lịch trực này? Vui lòng liên hệ Admin để sắp xếp thay thế.')) {
      try {
        await updateDoc(doc(db, 'duties', dutyId), { status: 'rejected' });
        toast.success('Đã từ chối lịch trực');
      } catch (error) {
        toast.error('Lỗi: ' + (error as Error).message);
      }
    }
  };

  const handleSwapRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDuty || !swapTargetId) return;

    try {
      await addDoc(collection(db, 'swaps'), {
        unitId: profile?.unitId,
        requesterId: profile?.uid,
        targetId: swapTargetId,
        dutyId: selectedDuty.id,
        status: 'pending',
        createdAt: Date.now(),
      });
      toast.success('Đã gửi yêu cầu đổi ca trực');
      setIsSwapModalOpen(false);
      setSwapTargetId('');
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  const handleLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'leaves'), {
        unitId: profile?.unitId,
        hodId: profile?.uid,
        ...leaveData,
        status: 'pending',
      });
      toast.success('Đã gửi yêu cầu nghỉ/đi công tác');
      setIsLeaveModalOpen(false);
      setLeaveData({ startDate: '', endDate: '', type: 'leave', reason: '' });
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-stone-800"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-serif italic text-stone-900">Lịch trực của tôi</h2>
          <p className="text-stone-500">Quản lý lịch trực, xác nhận hoặc yêu cầu thay đổi.</p>
        </div>
        <button 
          onClick={() => setIsLeaveModalOpen(true)}
          className="bg-stone-100 text-stone-900 px-6 py-3 rounded-xl hover:bg-stone-200 transition-all flex items-center gap-2"
        >
          <Plane size={18} />
          <span>Đăng ký nghỉ / Công tác</span>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* My Duties List */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <CalendarIcon size={20} className="text-stone-400" />
            <span>Các ca trực sắp tới</span>
          </h3>
          
          {myDuties.length > 0 ? (
            myDuties.map((duty) => (
              <motion.div 
                key={duty.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="flex items-center gap-6">
                  <div className="w-16 h-16 rounded-2xl bg-stone-900 text-white flex flex-col items-center justify-center">
                    <span className="text-xs uppercase font-bold leading-none mb-1">
                      {format(parseISO(duty.date), 'MMM', { locale: vi })}
                    </span>
                    <span className="text-2xl font-bold leading-none">
                      {format(parseISO(duty.date), 'dd')}
                    </span>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-stone-900">
                      {format(parseISO(duty.date), 'EEEE, dd/MM/yyyy', { locale: vi })}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        duty.status === 'confirmed' ? 'bg-blue-50 text-blue-600' :
                        duty.status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                        duty.status === 'rejected' ? 'bg-red-50 text-red-600' :
                        'bg-amber-50 text-amber-600'
                      }`}>
                        {duty.status === 'confirmed' ? 'Đã xác nhận' :
                         duty.status === 'completed' ? 'Hoàn thành' :
                         duty.status === 'rejected' ? 'Từ chối' : 'Chờ xác nhận'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {duty.status === 'pending' && (
                    <>
                      <button 
                        onClick={() => handleConfirm(duty.id!)}
                        className="flex-1 md:flex-none px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors flex items-center justify-center gap-2 font-bold text-sm"
                      >
                        <CheckCircle2 size={16} />
                        Xác nhận
                      </button>
                      <button 
                        onClick={() => handleReject(duty.id!)}
                        className="flex-1 md:flex-none px-4 py-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors flex items-center justify-center gap-2 font-bold text-sm"
                      >
                        <XCircle size={16} />
                        Từ chối
                      </button>
                    </>
                  )}
                  <button 
                    onClick={() => {
                      setSelectedDuty(duty);
                      setIsSwapModalOpen(true);
                    }}
                    className="flex-1 md:flex-none px-4 py-2 bg-stone-100 text-stone-600 rounded-xl hover:bg-stone-200 transition-colors flex items-center justify-center gap-2 font-bold text-sm"
                  >
                    <ArrowLeftRight size={16} />
                    Đổi ca
                  </button>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="bg-white p-12 rounded-3xl border border-stone-200 text-center text-stone-400 italic">
              Bạn không có ca trực nào sắp tới.
            </div>
          )}
        </div>

        {/* My Leaves List */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Plane size={20} className="text-stone-400" />
            <span>Lịch nghỉ / Công tác</span>
          </h3>
          
          <div className="space-y-3">
            {myLeaves.length > 0 ? (
              myLeaves.map((leave) => (
                <div key={leave.id} className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      leave.type === 'trip' ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'
                    }`}>
                      {leave.type === 'trip' ? 'Công tác' : 'Nghỉ phép'}
                    </span>
                    <span className={`text-[10px] font-bold uppercase ${
                      leave.status === 'approved' ? 'text-emerald-500' :
                      leave.status === 'rejected' ? 'text-red-500' : 'text-amber-500'
                    }`}>
                      {leave.status === 'approved' ? 'Đã duyệt' :
                       leave.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-stone-900">
                    {format(parseISO(leave.startDate), 'dd/MM')} - {format(parseISO(leave.endDate), 'dd/MM/yyyy')}
                  </p>
                  {leave.reason && <p className="text-xs text-stone-500 mt-1 italic truncate">{leave.reason}</p>}
                </div>
              ))
            ) : (
              <p className="text-center text-stone-400 py-8 italic text-sm">Chưa có lịch nghỉ.</p>
            )}
          </div>
        </div>
      </div>

      {/* Swap Modal */}
      <AnimatePresence>
        {isSwapModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSwapModalOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl relative z-10 p-8"
            >
              <h3 className="text-2xl font-serif italic text-stone-900 mb-6 flex items-center gap-3">
                <ArrowLeftRight className="text-stone-400" />
                Yêu cầu đổi ca trực
              </h3>
              
              <div className="mb-6 p-4 bg-stone-50 rounded-2xl border border-stone-100">
                <p className="text-xs font-bold text-stone-400 uppercase tracking-widest mb-1">Ca trực hiện tại</p>
                <p className="text-lg font-bold text-stone-900">
                  {selectedDuty && format(parseISO(selectedDuty.date), 'EEEE, dd/MM/yyyy', { locale: vi })}
                </p>
              </div>

              <form onSubmit={handleSwapRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Chọn người muốn đổi cùng</label>
                  <select 
                    required
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                    value={swapTargetId}
                    onChange={(e) => setSwapTargetId(e.target.value)}
                  >
                    <option value="">-- Chọn HOD --</option>
                    {hods.map(hod => (
                      <option key={hod.uid} value={hod.uid}>{hod.name} ({hod.department})</option>
                    ))}
                  </select>
                </div>
                
                <div className="pt-4 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsSwapModalOpen(false)}
                    className="flex-1 py-3 text-stone-600 font-bold hover:bg-stone-50 rounded-xl transition-colors"
                  >
                    Hủy
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-3 bg-stone-900 text-white font-bold rounded-xl hover:bg-stone-800 transition-colors shadow-lg shadow-stone-200"
                  >
                    Gửi yêu cầu
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Leave Modal */}
      <AnimatePresence>
        {isLeaveModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsLeaveModalOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl relative z-10 p-8"
            >
              <h3 className="text-2xl font-serif italic text-stone-900 mb-6 flex items-center gap-3">
                <Plane className="text-stone-400" />
                Đăng ký nghỉ / Công tác
              </h3>
              
              <form onSubmit={handleLeaveRequest} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Từ ngày</label>
                    <input 
                      required
                      type="date" 
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                      value={leaveData.startDate}
                      onChange={(e) => setLeaveData({ ...leaveData, startDate: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Đến ngày</label>
                    <input 
                      required
                      type="date" 
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                      value={leaveData.endDate}
                      onChange={(e) => setLeaveData({ ...leaveData, endDate: e.target.value })}
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Loại hình</label>
                  <div className="flex gap-4 mt-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="leaveType" 
                        className="accent-stone-900"
                        checked={leaveData.type === 'leave'}
                        onChange={() => setLeaveData({ ...leaveData, type: 'leave' })}
                      />
                      <span className="text-sm font-medium text-stone-700">Nghỉ phép</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input 
                        type="radio" 
                        name="leaveType" 
                        className="accent-stone-900"
                        checked={leaveData.type === 'trip'}
                        onChange={() => setLeaveData({ ...leaveData, type: 'trip' })}
                      />
                      <span className="text-sm font-medium text-stone-700">Công tác</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Lý do (Tùy chọn)</label>
                  <textarea 
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200 h-24 resize-none"
                    value={leaveData.reason}
                    onChange={(e) => setLeaveData({ ...leaveData, reason: e.target.value })}
                    placeholder="Nhập lý do..."
                  />
                </div>
                
                <div className="pt-4 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsLeaveModalOpen(false)}
                    className="flex-1 py-3 text-stone-600 font-bold hover:bg-stone-50 rounded-xl transition-colors"
                  >
                    Hủy
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-3 bg-stone-900 text-white font-bold rounded-xl hover:bg-stone-800 transition-colors shadow-lg shadow-stone-200"
                  >
                    Gửi yêu cầu
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
