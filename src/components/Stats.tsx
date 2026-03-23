import { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { Duty, HOD } from '../types';
import { format, startOfMonth, endOfMonth, subMonths, eachMonthOfInterval, startOfYear, endOfYear, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { Download, Filter, TrendingUp, Users, Calendar as CalendarIcon, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';

interface StatsProps {
  profile: HOD | null;
}

export default function Stats({ profile }: StatsProps) {
  const [duties, setDuties] = useState<Duty[]>([]);
  const [hods, setHods] = useState<HOD[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({
    start: format(startOfMonth(subMonths(new Date(), 2)), 'yyyy-MM-dd'),
    end: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
  });

  useEffect(() => {
    if (!profile?.unitId) return;

    // Fetch all duties in range for unit
    const q = query(
      collection(db, 'duties'),
      where('unitId', '==', profile.unitId),
      where('date', '>=', dateRange.start),
      where('date', '<=', dateRange.end),
      orderBy('date', 'asc')
    );

    const unsubscribeDuties = onSnapshot(q, (snapshot) => {
      setDuties(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Duty)));
    });

    // Fetch HODs for unit
    const unsubscribeHods = onSnapshot(query(collection(db, 'hods'), where('unitId', '==', profile.unitId)), (snapshot) => {
      setHods(snapshot.docs.map(doc => ({ ...doc.data() } as HOD)));
      setLoading(false);
    });

    return () => {
      unsubscribeDuties();
      unsubscribeHods();
    };
  }, [dateRange, profile]);

  // Process data for charts
  const hodStats = hods.map(hod => {
    const hodDuties = duties.filter(d => d.hodId === hod.uid);
    return {
      name: hod.name,
      total: hodDuties.length,
      completed: hodDuties.filter(d => d.status === 'completed').length,
      confirmed: hodDuties.filter(d => d.status === 'confirmed').length,
      pending: hodDuties.filter(d => d.status === 'pending').length,
      skipped: hodDuties.filter(d => d.status === 'skipped').length,
    };
  }).sort((a, b) => b.total - a.total);

  const statusData = [
    { name: 'Hoàn thành', value: duties.filter(d => d.status === 'completed').length, color: '#10b981' },
    { name: 'Đã xác nhận', value: duties.filter(d => d.status === 'confirmed').length, color: '#3b82f6' },
    { name: 'Chờ xác nhận', value: duties.filter(d => d.status === 'pending').length, color: '#f59e0b' },
    { name: 'Bỏ qua', value: duties.filter(d => d.status === 'skipped').length, color: '#a8a29e' },
  ].filter(d => d.value > 0);

  const exportToCSV = () => {
    const headers = ['Họ tên', 'Bộ phận', 'Tổng ca trực', 'Hoàn thành', 'Đã xác nhận', 'Chờ xác nhận', 'Bỏ qua'];
    const rows = hodStats.map(s => {
      const hod = hods.find(h => h.name === s.name);
      return [s.name, hod?.department || '', s.total, s.completed, s.confirmed, s.pending, s.skipped];
    });
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `thong_ke_truc_mod_${dateRange.start}_den_${dateRange.end}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
          <h2 className="text-3xl font-serif italic text-stone-900">Thống kê & Báo cáo</h2>
          <p className="text-stone-500">Phân tích dữ liệu trực MOD và xuất báo cáo định kỳ.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-white border border-stone-200 rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-2 flex items-center gap-2 border-r border-stone-100">
              <Filter size={14} className="text-stone-400" />
              <input 
                type="date" 
                className="text-xs font-bold text-stone-900 bg-transparent focus:outline-none"
                value={dateRange.start}
                onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              />
            </div>
            <div className="px-4 py-2 flex items-center gap-2">
              <input 
                type="date" 
                className="text-xs font-bold text-stone-900 bg-transparent focus:outline-none"
                value={dateRange.end}
                onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              />
            </div>
          </div>
          <button 
            onClick={exportToCSV}
            className="bg-stone-900 text-white px-6 py-3 rounded-xl hover:bg-stone-800 transition-all flex items-center gap-2 shadow-lg shadow-stone-200"
          >
            <Download size={18} />
            <span className="hidden md:inline">Xuất CSV</span>
          </button>
        </div>
      </header>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center text-stone-600">
              <CalendarIcon size={20} />
            </div>
            <p className="text-xs uppercase tracking-widest font-bold text-stone-500">Tổng ca trực</p>
          </div>
          <p className="text-4xl font-serif italic text-stone-900">{duties.length}</p>
          <p className="text-xs text-stone-400 mt-2">Trong khoảng thời gian đã chọn</p>
        </div>
        
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CheckCircle2 size={20} />
            </div>
            <p className="text-xs uppercase tracking-widest font-bold text-stone-500">Hoàn thành</p>
          </div>
          <p className="text-4xl font-serif italic text-stone-900">
            {duties.filter(d => d.status === 'completed').length}
          </p>
          <p className="text-xs text-stone-400 mt-2">Đã được Giám đốc phê duyệt</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <TrendingUp size={20} />
            </div>
            <p className="text-xs uppercase tracking-widest font-bold text-stone-500">Tỉ lệ hoàn thành</p>
          </div>
          <p className="text-4xl font-serif italic text-stone-900">
            {duties.length > 0 ? Math.round((duties.filter(d => d.status === 'completed').length / duties.length) * 100) : 0}%
          </p>
          <p className="text-xs text-stone-400 mt-2">Dựa trên tổng số ca đã phân công</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-white p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h3 className="text-lg font-bold text-stone-900 mb-8">Số lượt trực theo từng HOD</h3>
          <div className="h-[400px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hodStats} layout="vertical" margin={{ left: 40, right: 40 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f5f5f4" />
                <XAxis type="number" hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fontWeight: 500, fill: '#78716c' }}
                  width={120}
                />
                <Tooltip 
                  cursor={{ fill: '#f5f5f4' }}
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="total" fill="#1c1917" radius={[0, 8, 8, 0]} barSize={24}>
                  {hodStats.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#1c1917' : '#78716c'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pie Chart */}
        <div className="bg-white p-8 rounded-3xl border border-stone-200 shadow-sm">
          <h3 className="text-lg font-bold text-stone-900 mb-8">Trạng thái ca trực</h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-3 mt-4">
            {statusData.map((item, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-sm text-stone-600">{item.name}</span>
                </div>
                <span className="text-sm font-bold text-stone-900">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed Table */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-stone-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-stone-900">Chi tiết theo cá nhân</h3>
          <Users size={20} className="text-stone-300" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50/50">
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest">HOD</th>
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest text-center">Tổng ca</th>
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest text-center">Hoàn thành</th>
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest text-center">Xác nhận</th>
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest text-center">Chờ</th>
                <th className="px-6 py-4 text-xs font-bold text-stone-400 uppercase tracking-widest text-center">Bỏ qua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {hodStats.map((stat, i) => (
                <tr key={i} className="hover:bg-stone-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-stone-900">{stat.name}</p>
                    <p className="text-xs text-stone-500">{hods.find(h => h.name === stat.name)?.department}</p>
                  </td>
                  <td className="px-6 py-4 text-center font-bold text-stone-900">{stat.total}</td>
                  <td className="px-6 py-4 text-center">
                    <span className="text-emerald-600 font-bold">{stat.completed}</span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="text-blue-600 font-bold">{stat.confirmed}</span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="text-amber-600 font-bold">{stat.pending}</span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="text-stone-400 font-bold">{stat.skipped}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
