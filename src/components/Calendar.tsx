import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, orderBy, getDocs, doc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Duty, HOD, Settings, DutyStatus } from '../types';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths, 
  getDay, 
  parseISO, 
  isAfter, 
  startOfToday,
  addDays
} from 'date-fns';
import { vi } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Wand2, User, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';

interface CalendarProps {
  profile: HOD | null;
}

export default function Calendar({ profile }: CalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [duties, setDuties] = useState<Duty[]>([]);
  const [hods, setHods] = useState<HOD[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (!profile?.unitId) return;
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    // Fetch duties for current month and unit
    const q = query(
      collection(db, 'duties'),
      where('unitId', '==', profile.unitId),
      where('date', '>=', format(monthStart, 'yyyy-MM-dd')),
      where('date', '<=', format(monthEnd, 'yyyy-MM-dd')),
      orderBy('date', 'asc')
    );

    const unsubscribeDuties = onSnapshot(q, (snapshot) => {
      setDuties(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Duty)));
    });

    // Fetch HODs for unit
    const hodsQ = query(collection(db, 'hods'), where('unitId', '==', profile.unitId));
    const unsubscribeHods = onSnapshot(hodsQ, (snapshot) => {
      setHods(snapshot.docs.map(doc => ({ ...doc.data() } as HOD)));
    });

    // Fetch Settings for unit
    const unsubscribeSettings = onSnapshot(doc(db, 'settings', profile.unitId), (snapshot) => {
      if (snapshot.exists()) {
        setSettings(snapshot.data() as Settings);
      }
      setLoading(false);
    });

    return () => {
      unsubscribeDuties();
      unsubscribeHods();
      unsubscribeSettings();
    };
  }, [currentMonth, profile]);

  const days = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  });

  const getDutyForDay = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    return duties.find(d => d.date === dateStr);
  };

  const getHOD = (id: string) => hods.find(h => h.uid === id);

  const generateSchedule = async () => {
    if (!settings || hods.length === 0 || !profile?.unitId) {
      toast.error('Vui lòng cài đặt hệ thống và danh sách HOD trước.');
      return;
    }

    if (!window.confirm('Hệ thống sẽ tự động phân bổ lịch trực cho tháng này dựa trên cài đặt. Bạn có muốn tiếp tục?')) {
      return;
    }

    setIsGenerating(true);
    try {
      const activeHods = hods.filter(h => h.isActive).sort((a, b) => (a.order || 0) - (b.order || 0));
      if (activeHods.length === 0) throw new Error('Không có HOD nào đang hoạt động.');

      const batch = writeBatch(db);
      let cycleIndex = settings.currentCycleIndex || 0;
      
      const monthDays = eachDayOfInterval({
        start: startOfMonth(currentMonth),
        end: endOfMonth(currentMonth),
      });

      let addedCount = 0;
      for (const day of monthDays) {
        const dateStr = format(day, 'yyyy-MM-dd');
        const dayOfWeek = getDay(day);
        
        // Skip if not a duty day or is a holiday
        if (!settings.dutyDays.includes(dayOfWeek) || settings.holidays.includes(dateStr)) {
          continue;
        }

        // Skip if already assigned
        if (duties.some(d => d.date === dateStr)) {
          continue;
        }

        // Assign next HOD in cycle
        const assignedHOD = activeHods[cycleIndex % activeHods.length];
        const dutyRef = doc(collection(db, 'duties'));
        batch.set(dutyRef, {
          date: dateStr,
          hodId: assignedHOD.uid,
          unitId: profile.unitId,
          status: 'pending',
          createdAt: Date.now()
        });

        cycleIndex++;
        addedCount++;
      }

      if (addedCount > 0) {
        // Update cycle index in settings
        batch.update(doc(db, 'settings', profile.unitId), {
          currentCycleIndex: cycleIndex % activeHods.length
        });

        await batch.commit();
        toast.success(`Đã tạo ${addedCount} lịch trực tự động thành công!`);
      } else {
        toast('Không có ngày nào cần phân công thêm.', { icon: 'ℹ️' });
      }
    } catch (error) {
      toast.error('Lỗi khi tạo lịch: ' + (error as Error).message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStatusChange = async (dutyId: string, newStatus: DutyStatus) => {
    try {
      await updateDoc(doc(db, 'duties', dutyId), { status: newStatus });
      toast.success('Đã cập nhật trạng thái');
    } catch (error) {
      toast.error('Lỗi: ' + (error as Error).message);
    }
  };

  const getStatusIcon = (status: DutyStatus) => {
    switch (status) {
      case 'completed': return <CheckCircle2 size={14} className="text-emerald-500" />;
      case 'confirmed': return <Clock size={14} className="text-blue-500" />;
      case 'rejected': return <XCircle size={14} className="text-red-500" />;
      case 'skipped': return <AlertCircle size={14} className="text-stone-400" />;
      default: return <Clock size={14} className="text-amber-500" />;
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-serif italic text-stone-900">Lịch trực MOD</h2>
          <p className="text-stone-500">Xem và quản lý phân công trực của đơn vị.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-white border border-stone-200 rounded-xl overflow-hidden shadow-sm">
            <button 
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="p-3 hover:bg-stone-50 transition-colors border-r border-stone-100"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="px-6 py-3 font-bold text-stone-900 min-w-[160px] text-center">
              {format(currentMonth, 'MMMM yyyy', { locale: vi })}
            </div>
            <button 
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
              className="p-3 hover:bg-stone-50 transition-colors border-l border-stone-100"
            >
              <ChevronRight size={20} />
            </button>
          </div>
          
          {(profile?.role === 'super_admin' || profile?.role === 'unit_admin') && (
            <button 
              onClick={generateSchedule}
              disabled={isGenerating}
              className="bg-stone-900 text-white px-6 py-3 rounded-xl hover:bg-stone-800 transition-all flex items-center gap-2 shadow-lg shadow-stone-200 disabled:opacity-50"
            >
              <Wand2 size={18} className={isGenerating ? 'animate-spin' : ''} />
              <span>{isGenerating ? 'Đang tạo...' : 'Tạo lịch tự động'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Calendar Grid */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 border-b border-stone-100 bg-stone-50/50">
          {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map(day => (
            <div key={day} className="py-4 text-center text-xs font-bold text-stone-400 uppercase tracking-widest">
              {day}
            </div>
          ))}
        </div>
        
        <div className="grid grid-cols-7">
          {/* Empty cells for start of month */}
          {Array.from({ length: getDay(startOfMonth(currentMonth)) }).map((_, i) => (
            <div key={`empty-${i}`} className="h-32 md:h-40 border-b border-r border-stone-100 bg-stone-50/20" />
          ))}
          
          {days.map(day => {
            const duty = getDutyForDay(day);
            const hod = duty ? getHOD(duty.hodId) : null;
            const isTodayDate = isSameDay(day, new Date());
            const isPast = isAfter(startOfToday(), day);
            const isHoliday = settings?.holidays.includes(format(day, 'yyyy-MM-dd'));
            const isDutyDay = settings?.dutyDays.includes(getDay(day));

            return (
              <div 
                key={day.toString()} 
                className={`h-32 md:h-40 border-b border-r border-stone-100 p-2 md:p-3 flex flex-col transition-colors ${
                  isTodayDate ? 'bg-stone-900/5' : ''
                } ${!isDutyDay || isHoliday ? 'bg-stone-50/50' : 'hover:bg-stone-50/30'}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-sm font-bold ${
                    isTodayDate ? 'w-7 h-7 bg-stone-900 text-white rounded-full flex items-center justify-center' : 
                    isPast ? 'text-stone-300' : 'text-stone-900'
                  }`}>
                    {format(day, 'd')}
                  </span>
                  {isHoliday && (
                    <span className="text-[10px] bg-red-50 text-red-500 px-1.5 py-0.5 rounded font-bold uppercase">Nghỉ</span>
                  )}
                </div>

                {duty && hod ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`flex-1 p-2 rounded-xl border flex flex-col justify-between ${
                      duty.status === 'completed' ? 'bg-emerald-50 border-emerald-100' :
                      duty.status === 'confirmed' ? 'bg-blue-50 border-blue-100' :
                      duty.status === 'rejected' ? 'bg-red-50 border-red-100' :
                      'bg-white border-stone-200 shadow-sm'
                    }`}
                  >
                    <div className="flex items-start gap-1.5">
                      <div className="shrink-0 mt-0.5">
                        {getStatusIcon(duty.status)}
                      </div>
                      <p className="text-[10px] md:text-xs font-bold text-stone-900 leading-tight truncate">
                        {hod.name}
                      </p>
                    </div>
                    
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[9px] text-stone-500 truncate">{hod.department}</span>
                      {(profile?.role === 'super_admin' || profile?.role === 'unit_admin') && !isPast && (
                        <div className="flex gap-1">
                          {/* Admin actions could go here */}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ) : !isHoliday && isDutyDay && !isPast && (
                  <div className="flex-1 border border-dashed border-stone-200 rounded-xl flex items-center justify-center opacity-40">
                    <User size={16} className="text-stone-300" />
                  </div>
                )}
              </div>
            );
          })}
          
          {/* Empty cells for end of month */}
          {Array.from({ length: 6 - getDay(endOfMonth(currentMonth)) }).map((_, i) => (
            <div key={`empty-end-${i}`} className="h-32 md:h-40 border-b border-r border-stone-100 bg-stone-50/20" />
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-6 p-6 bg-white rounded-3xl border border-stone-200 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-amber-400" />
          <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">Chờ xác nhận</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-blue-400" />
          <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">Đã xác nhận</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-emerald-400" />
          <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">Hoàn thành</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-red-400" />
          <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">Từ chối / Nghỉ</span>
        </div>
      </div>
    </div>
  );
}
