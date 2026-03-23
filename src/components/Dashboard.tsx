import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { Duty, HOD } from '../types';
import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Calendar as CalendarIcon, User, Clock, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';

interface DashboardProps {
  profile: HOD | null;
}

export default function Dashboard({ profile }: DashboardProps) {
  const [todayDuty, setTodayDuty] = useState<{ duty: Duty; hod: HOD } | null>(null);
  const [upcomingDuties, setUpcomingDuties] = useState<{ duty: Duty; hod: HOD }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.unitId) return;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    
    // Fetch today's duty for unit
    const todayQuery = query(
      collection(db, 'duties'),
      where('unitId', '==', profile.unitId),
      where('date', '==', todayStr),
      limit(1)
    );

    const unsubscribeToday = onSnapshot(todayQuery, async (snapshot) => {
      if (!snapshot.empty) {
        const duty = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Duty;
        const hodSnap = await getDocs(query(collection(db, 'hods'), where('uid', '==', duty.hodId)));
        if (!hodSnap.empty) {
          setTodayDuty({ duty, hod: hodSnap.docs[0].data() as HOD });
        }
      } else {
        setTodayDuty(null);
      }
    });

    // Fetch upcoming duties for unit
    const upcomingQuery = query(
      collection(db, 'duties'),
      where('unitId', '==', profile.unitId),
      where('date', '>', todayStr),
      orderBy('date', 'asc'),
      limit(5)
    );

    const unsubscribeUpcoming = onSnapshot(upcomingQuery, async (snapshot) => {
      const dutiesWithHods = await Promise.all(
        snapshot.docs.map(async (doc) => {
          const duty = { id: doc.id, ...doc.data() } as Duty;
          const hodSnap = await getDocs(query(collection(db, 'hods'), where('uid', '==', duty.hodId)));
          return {
            duty,
            hod: hodSnap.empty ? null : (hodSnap.docs[0].data() as HOD),
          };
        })
      );
      setUpcomingDuties(dutiesWithHods.filter((d) => d.hod !== null) as { duty: Duty; hod: HOD }[]);
      setLoading(false);
    });

    return () => {
      unsubscribeToday();
      unsubscribeUpcoming();
    };
  }, [profile]);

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
        <h2 className="text-3xl font-serif italic text-stone-900">Chào mừng, {profile?.name}</h2>
        <p className="text-stone-500 mt-1">Hôm nay là {format(new Date(), 'EEEE, dd/MM/yyyy', { locale: vi })}</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Today's MOD */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-stone-900 text-white p-8 rounded-3xl shadow-2xl relative overflow-hidden"
        >
          <div className="relative z-10">
            <div className="flex items-center gap-2 text-stone-400 uppercase tracking-widest text-xs font-bold mb-4">
              <Clock size={14} />
              <span>Trực MOD Hôm Nay</span>
            </div>
            
            {todayDuty ? (
              <div className="flex flex-col md:flex-row md:items-center gap-8">
                <div className="flex-1">
                  <h3 className="text-4xl font-serif italic mb-2">{todayDuty.hod.name}</h3>
                  <p className="text-stone-400 text-lg">{todayDuty.hod.department}</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <span className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                      todayDuty.duty.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                      todayDuty.duty.status === 'confirmed' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                      'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {todayDuty.duty.status === 'completed' ? 'Đã hoàn thành' :
                       todayDuty.duty.status === 'confirmed' ? 'Đã xác nhận' : 'Chờ xác nhận'}
                    </span>
                  </div>
                </div>
                <div className="hidden md:block">
                  <div className="w-32 h-32 rounded-full border-4 border-stone-800 flex items-center justify-center bg-stone-800/50">
                    <User size={64} className="text-stone-600" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-stone-500">
                <AlertCircle size={48} className="mx-auto mb-4 opacity-20" />
                <p className="text-xl italic">Không có lịch trực được phân công cho hôm nay.</p>
              </div>
            )}
          </div>
          
          {/* Decorative background elements */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-stone-800/20 rounded-full -mr-32 -mt-32 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-stone-800/10 rounded-full -ml-24 -mb-24 blur-2xl" />
        </motion.div>

        {/* Upcoming Duties */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm"
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-stone-900">Lịch trực sắp tới</h3>
            <CalendarIcon size={18} className="text-stone-400" />
          </div>
          
          <div className="space-y-4">
            {upcomingDuties.length > 0 ? (
              upcomingDuties.map(({ duty, hod }, index) => (
                <div 
                  key={duty.id} 
                  className={`flex items-center gap-4 p-3 rounded-2xl transition-colors ${
                    index === 0 ? 'bg-stone-50 border border-stone-100' : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-stone-100 flex flex-col items-center justify-center text-stone-600">
                    <span className="text-[10px] uppercase font-bold leading-none">
                      {format(parseISO(duty.date), 'MMM', { locale: vi })}
                    </span>
                    <span className="text-lg font-bold leading-none">
                      {format(parseISO(duty.date), 'dd')}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">{hod.name}</p>
                    <p className="text-xs text-stone-500 truncate">
                      {isTomorrow(parseISO(duty.date)) ? 'Ngày mai' : format(parseISO(duty.date), 'EEEE', { locale: vi })}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-stone-400 py-8 italic text-sm">Chưa có lịch trực tiếp theo.</p>
            )}
          </div>
          
          <button className="w-full mt-6 py-3 text-sm font-bold text-stone-600 hover:text-stone-900 transition-colors border-t border-stone-100 pt-4">
            Xem tất cả lịch trực
          </button>
        </motion.div>
      </div>

      {/* Quick Actions / Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Tổng số HODs', value: '12', color: 'bg-stone-100' },
          { label: 'Lượt trực/tháng', value: '2.5', color: 'bg-stone-100' },
          { label: 'Chờ phê duyệt', value: '3', color: 'bg-amber-50' },
          { label: 'Hoàn thành', value: '98%', color: 'bg-emerald-50' },
        ].map((stat, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className={`${stat.color} p-6 rounded-2xl border border-stone-200/50`}
          >
            <p className="text-xs uppercase tracking-widest font-bold text-stone-500 mb-1">{stat.label}</p>
            <p className="text-2xl font-serif italic text-stone-900">{stat.value}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
