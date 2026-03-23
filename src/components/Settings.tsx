import { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Settings as SettingsType, HOD } from '../types';
import { Calendar as CalendarIcon, Plus, Trash2, Save, Info } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { toast } from 'react-hot-toast';

interface Props {
  profile: HOD | null;
}

export default function Settings({ profile }: Props) {
  const [settings, setSettings] = useState<SettingsType>({
    unitId: profile?.unitId || '',
    dutyDays: [1, 2, 3, 4, 5, 6], // Mon-Sat
    holidays: [],
    currentCycleIndex: 0,
  });
  const [loading, setLoading] = useState(true);
  const [newHoliday, setNewHoliday] = useState('');

  useEffect(() => {
    if (!profile?.unitId) return;
    setSettings(prev => ({ ...prev, unitId: profile.unitId }));
    const unsubscribe = onSnapshot(doc(db, 'settings', profile.unitId), (snapshot) => {
      if (snapshot.exists()) {
        setSettings(snapshot.data() as SettingsType);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [profile]);

  const handleSave = async () => {
    if (!profile?.unitId) return;
    try {
      await setDoc(doc(db, 'settings', profile.unitId), settings);
      toast.success('Đã lưu cài đặt hệ thống');
    } catch (error) {
      toast.error('Lỗi khi lưu: ' + (error as Error).message);
    }
  };

  const toggleDay = (day: number) => {
    setSettings(prev => {
      const newDays = prev.dutyDays.includes(day)
        ? prev.dutyDays.filter(d => d !== day)
        : [...prev.dutyDays, day].sort();
      return { ...prev, dutyDays: newDays };
    });
  };

  const addHoliday = () => {
    if (!newHoliday) return;
    if (settings.holidays.includes(newHoliday)) {
      toast.error('Ngày này đã có trong danh sách nghỉ');
      return;
    }
    setSettings(prev => ({
      ...prev,
      holidays: [...prev.holidays, newHoliday].sort()
    }));
    setNewHoliday('');
  };

  const removeHoliday = (date: string) => {
    setSettings(prev => ({
      ...prev,
      holidays: prev.holidays.filter(h => h !== date)
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-stone-800"></div>
      </div>
    );
  }

  const daysOfWeek = [
    { id: 0, name: 'Chủ Nhật' },
    { id: 1, name: 'Thứ Hai' },
    { id: 2, name: 'Thứ Ba' },
    { id: 3, name: 'Thứ Tư' },
    { id: 4, name: 'Thứ Năm' },
    { id: 5, name: 'Thứ Sáu' },
    { id: 6, name: 'Thứ Bảy' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-serif italic text-stone-900">Cài đặt hệ thống</h2>
          <p className="text-stone-500">Cấu hình lịch trực, ngày nghỉ và quy tắc phân công.</p>
        </div>
        <button 
          onClick={handleSave}
          className="bg-stone-900 text-white px-6 py-3 rounded-xl hover:bg-stone-800 transition-all flex items-center gap-2 shadow-lg shadow-stone-200"
        >
          <Save size={18} />
          <span>Lưu cài đặt</span>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Duty Days */}
        <div className="bg-white p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h3 className="text-lg font-bold text-stone-900 mb-6 flex items-center gap-2">
            <CalendarIcon size={20} className="text-stone-400" />
            <span>Ngày trực trong tuần</span>
          </h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {daysOfWeek.map((day) => (
              <button
                key={day.id}
                onClick={() => toggleDay(day.id)}
                className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                  settings.dutyDays.includes(day.id)
                    ? 'bg-stone-900 text-white border-stone-900 shadow-md'
                    : 'bg-stone-50 text-stone-600 border-stone-100 hover:bg-stone-100'
                }`}
              >
                <span className="font-medium">{day.name}</span>
                {settings.dutyDays.includes(day.id) && <div className="w-2 h-2 rounded-full bg-emerald-400" />}
              </button>
            ))}
          </div>
          
          <div className="mt-8 p-4 bg-amber-50 rounded-2xl border border-amber-100 flex gap-3">
            <Info className="text-amber-500 shrink-0" size={20} />
            <p className="text-xs text-amber-700 leading-relaxed">
              Hệ thống sẽ chỉ phân công lịch trực vào những ngày được chọn ở trên. 
              Các ngày không được chọn sẽ được bỏ qua trong quá trình tự động phân bổ.
            </p>
          </div>
        </div>

        {/* Holidays */}
        <div className="bg-white p-8 rounded-3xl border border-stone-200 shadow-sm flex flex-col">
          <h3 className="text-lg font-bold text-stone-900 mb-6 flex items-center gap-2">
            <CalendarIcon size={20} className="text-stone-400" />
            <span>Ngày nghỉ lễ / Tết</span>
          </h3>
          
          <div className="flex gap-2 mb-6">
            <input 
              type="date" 
              className="flex-1 px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
              value={newHoliday}
              onChange={(e) => setNewHoliday(e.target.value)}
            />
            <button 
              onClick={addHoliday}
              className="bg-stone-100 text-stone-900 p-3 rounded-xl hover:bg-stone-200 transition-colors"
            >
              <Plus size={24} />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto max-h-[300px] space-y-2 pr-2 custom-scrollbar">
            {settings.holidays.length > 0 ? (
              settings.holidays.map((date) => (
                <div key={date} className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-100 group">
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-stone-900">
                      {format(parseISO(date), 'dd/MM/yyyy')}
                    </span>
                    <span className="text-xs text-stone-500">
                      {format(parseISO(date), 'EEEE', { locale: vi })}
                    </span>
                  </div>
                  <button 
                    onClick={() => removeHoliday(date)}
                    className="p-2 text-stone-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-center text-stone-400 py-12 italic text-sm">Chưa có ngày nghỉ nào được cài đặt.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
