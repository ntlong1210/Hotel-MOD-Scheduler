import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, orderBy, doc, updateDoc, getDoc, writeBatch, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { Duty, HOD, Leave, SwapRequest, ApprovalStatus } from '../types';
import { format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { CheckCircle2, XCircle, ArrowLeftRight, Plane, User, Clock, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';

interface ApprovalsProps {
  profile: HOD | null;
}

export default function Approvals({ profile }: ApprovalsProps) {
  const [pendingSwaps, setPendingSwaps] = useState<SwapRequest[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<Leave[]>([]);
  const [pendingDuties, setPendingDuties] = useState<Duty[]>([]);
  const [hods, setHods] = useState<HOD[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'swaps' | 'leaves' | 'duties'>('swaps');

  useEffect(() => {
    if (!profile?.unitId) return;

    // Fetch pending swaps for unit
    const unsubscribeSwaps = onSnapshot(
      query(collection(db, 'swaps'), where('unitId', '==', profile.unitId), where('status', '==', 'pending'), orderBy('createdAt', 'desc')),
      (snapshot) => setPendingSwaps(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as SwapRequest)))
    );

    // Fetch pending leaves for unit
    const unsubscribeLeaves = onSnapshot(
      query(collection(db, 'leaves'), where('unitId', '==', profile.unitId), where('status', '==', 'pending'), orderBy('startDate', 'asc')),
      (snapshot) => setPendingLeaves(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Leave)))
    );

    // Fetch pending/confirmed duties to mark as completed for unit
    const unsubscribeDuties = onSnapshot(
      query(collection(db, 'duties'), where('unitId', '==', profile.unitId), where('status', 'in', ['pending', 'confirmed']), orderBy('date', 'asc')),
      (snapshot) => setPendingDuties(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Duty)))
    );

    // Fetch HODs for context in unit
    const unsubscribeHods = onSnapshot(query(collection(db, 'hods'), where('unitId', '==', profile.unitId)), (snapshot) => {
      setHods(snapshot.docs.map(doc => ({ ...doc.data() } as HOD)));
      setLoading(false);
    });

    return () => {
      unsubscribeSwaps();
      unsubscribeLeaves();
      unsubscribeDuties();
      unsubscribeHods();
    };
  }, [profile]);

  const getHOD = (id: string) => hods.find(h => h.uid === id);

  const handleSwapApproval = async (swap: SwapRequest, status: ApprovalStatus) => {
    try {
      const batch = writeBatch(db);
      
      // Update swap request status
      batch.update(doc(db, 'swaps', swap.id!), { status });

      if (status === 'approved') {
        // If approved, swap the HODs in the duties
        // The user mentioned: "Khi đổi ca trực cho người khác thì lịch trực của 2 người sẽ hoán đổi cho nhau trong vòng trực đó."
        // We need to find the duty for the target person as well to swap them.
        const dutyRef = doc(db, 'duties', swap.dutyId);
        const dutySnap = await getDoc(dutyRef);
        
        if (dutySnap.exists()) {
          const dutyData = dutySnap.data() as Duty;
          
          // Find target person's next duty to swap with
          const targetDutyQuery = query(
            collection(db, 'duties'),
            where('hodId', '==', swap.targetId),
            where('date', '>', dutyData.date),
            orderBy('date', 'asc')
          );
          const targetDutySnap = await getDocs(targetDutyQuery);
          
          if (!targetDutySnap.empty) {
            const targetDuty = targetDutySnap.docs[0];
            const targetDutyData = targetDuty.data() as Duty;
            
            // Swap HOD IDs
            batch.update(dutyRef, { hodId: swap.targetId });
            batch.update(doc(db, 'duties', targetDuty.id), { hodId: swap.requesterId });
            
            toast.success('Đã hoán đổi ca trực của 2 người');
          } else {
            // If no future duty for target, just change the current one
            batch.update(dutyRef, { hodId: swap.targetId });
            toast.success('Đã chuyển ca trực cho người được chọn');
          }
        }
      }

      await batch.commit();
      if (status === 'rejected') toast.success('Đã từ chối yêu cầu đổi ca');
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  const handleLeaveApproval = async (leave: Leave, status: ApprovalStatus) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'leaves', leave.id!), { status });

      if (status === 'approved') {
        // If approved, we need to skip any duties for this person during the leave period
        const dutiesToSkipQuery = query(
          collection(db, 'duties'),
          where('hodId', '==', leave.hodId),
          where('date', '>=', leave.startDate),
          where('date', '<=', leave.endDate)
        );
        const dutiesSnap = await getDocs(dutiesToSkipQuery);
        
        dutiesSnap.docs.forEach(dutyDoc => {
          batch.update(doc(db, 'duties', dutyDoc.id), { status: 'skipped' });
          // In a real app, we'd trigger a re-scheduling logic here to fill the gap
        });
      }

      await batch.commit();
      toast.success(`Đã ${status === 'approved' ? 'duyệt' : 'từ chối'} yêu cầu nghỉ`);
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  const handleDutyComplete = async (dutyId: string) => {
    try {
      await updateDoc(doc(db, 'duties', dutyId), { status: 'completed' });
      toast.success('Đã phê duyệt hoàn thành ca trực');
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
      <header>
        <h2 className="text-3xl font-serif italic text-stone-900">Phê duyệt yêu cầu</h2>
        <p className="text-stone-500">Xem xét và phê duyệt các yêu cầu đổi ca, nghỉ phép và hoàn thành trực.</p>
      </header>

      {/* Tabs */}
      <div className="flex gap-1 bg-stone-100 p-1 rounded-2xl w-fit">
        {[
          { id: 'swaps', label: 'Đổi ca', count: pendingSwaps.length, icon: ArrowLeftRight },
          { id: 'leaves', label: 'Nghỉ / Công tác', count: pendingLeaves.length, icon: Plane },
          { id: 'duties', label: 'Hoàn thành trực', count: pendingDuties.length, icon: CheckCircle2 },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl transition-all font-bold text-sm ${
              activeTab === tab.id 
                ? 'bg-white text-stone-900 shadow-sm' 
                : 'text-stone-500 hover:text-stone-700'
            }`}
          >
            <tab.icon size={16} />
            <span>{tab.label}</span>
            {tab.count > 0 && (
              <span className="bg-stone-900 text-white text-[10px] px-1.5 py-0.5 rounded-full min-w-[20px]">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="grid grid-cols-1 gap-6">
        <AnimatePresence mode="wait">
          {activeTab === 'swaps' && (
            <motion.div 
              key="swaps"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              {pendingSwaps.length > 0 ? (
                pendingSwaps.map((swap) => {
                  const requester = getHOD(swap.requesterId);
                  const target = getHOD(swap.targetId);
                  return (
                    <div key={swap.id} className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex items-center gap-6">
                        <div className="flex -space-x-4">
                          <div className="w-12 h-12 rounded-full border-2 border-white bg-stone-100 flex items-center justify-center text-stone-600 shadow-sm">
                            <User size={20} />
                          </div>
                          <div className="w-12 h-12 rounded-full border-2 border-white bg-stone-900 flex items-center justify-center text-white shadow-sm">
                            <User size={20} />
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-stone-900">
                            <span className="text-stone-500 font-normal">Yêu cầu từ:</span> {requester?.name}
                          </p>
                          <p className="text-sm font-bold text-stone-900">
                            <span className="text-stone-500 font-normal">Đổi với:</span> {target?.name}
                          </p>
                          <p className="text-xs text-stone-400 mt-1">
                            Gửi lúc: {format(swap.createdAt, 'HH:mm - dd/MM/yyyy')}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleSwapApproval(swap, 'approved')}
                          className="flex-1 md:flex-none px-6 py-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors font-bold text-sm"
                        >
                          Chấp nhận
                        </button>
                        <button 
                          onClick={() => handleSwapApproval(swap, 'rejected')}
                          className="flex-1 md:flex-none px-6 py-2.5 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors font-bold text-sm"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-20 text-center text-stone-400 italic bg-white rounded-3xl border border-stone-200">
                  Không có yêu cầu đổi ca nào đang chờ.
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'leaves' && (
            <motion.div 
              key="leaves"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              {pendingLeaves.length > 0 ? (
                pendingLeaves.map((leave) => {
                  const hod = getHOD(leave.hodId);
                  return (
                    <div key={leave.id} className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex items-center gap-6">
                        <div className="w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-600">
                          {leave.type === 'trip' ? <Plane size={24} /> : <Clock size={24} />}
                        </div>
                        <div>
                          <p className="text-lg font-bold text-stone-900">{hod?.name}</p>
                          <p className="text-sm text-stone-500">
                            {leave.type === 'trip' ? 'Công tác' : 'Nghỉ phép'}: {format(parseISO(leave.startDate), 'dd/MM')} - {format(parseISO(leave.endDate), 'dd/MM/yyyy')}
                          </p>
                          {leave.reason && <p className="text-xs text-stone-400 mt-1 italic">Lý do: {leave.reason}</p>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleLeaveApproval(leave, 'approved')}
                          className="flex-1 md:flex-none px-6 py-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors font-bold text-sm"
                        >
                          Duyệt nghỉ
                        </button>
                        <button 
                          onClick={() => handleLeaveApproval(leave, 'rejected')}
                          className="flex-1 md:flex-none px-6 py-2.5 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors font-bold text-sm"
                        >
                          Từ chối
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-20 text-center text-stone-400 italic bg-white rounded-3xl border border-stone-200">
                  Không có yêu cầu nghỉ nào đang chờ.
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'duties' && (
            <motion.div 
              key="duties"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              {pendingDuties.length > 0 ? (
                pendingDuties.map((duty) => {
                  const hod = getHOD(duty.hodId);
                  return (
                    <div key={duty.id} className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="flex items-center gap-6">
                        <div className="w-12 h-12 rounded-2xl bg-stone-900 text-white flex flex-col items-center justify-center">
                          <span className="text-[10px] uppercase font-bold leading-none">{format(parseISO(duty.date), 'MMM', { locale: vi })}</span>
                          <span className="text-lg font-bold leading-none">{format(parseISO(duty.date), 'dd')}</span>
                        </div>
                        <div>
                          <p className="text-lg font-bold text-stone-900">{hod?.name}</p>
                          <p className="text-sm text-stone-500">{hod?.department}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              duty.status === 'confirmed' ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                            }`}>
                              {duty.status === 'confirmed' ? 'Đã xác nhận' : 'Chờ xác nhận'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button 
                        onClick={() => handleDutyComplete(duty.id!)}
                        className="flex-1 md:flex-none px-6 py-2.5 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors font-bold text-sm flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 size={18} />
                        Phê duyệt hoàn thành
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="py-20 text-center text-stone-400 italic bg-white rounded-3xl border border-stone-200">
                  Không có ca trực nào cần phê duyệt hoàn thành.
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
