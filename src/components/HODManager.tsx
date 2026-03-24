import { useState, useEffect, useRef } from 'react';
import { collection, onSnapshot, query, orderBy, where, updateDoc, deleteDoc, doc, setDoc, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { HOD, Role, Unit } from '../types';
import { Plus, Search, Edit2, Trash2, UserPlus, Shield, User as UserIcon, Phone, MessageSquare, Upload, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import Papa from 'papaparse';

interface Props {
  profile: HOD | null;
}

export default function HODManager({ profile }: Props) {
  const [hods, setHods] = useState<HOD[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHOD, setEditingHOD] = useState<HOD | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    username: '',
    password: '',
    phone: '',
    department: '',
    role: 'hod' as Role,
    isActive: true,
    unitId: profile?.unitId || '',
  });

  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [unitSearchTerm, setUnitSearchTerm] = useState('');

  useEffect(() => {
    if (!profile) return;

    // Fetch HODs based on selection or role
    const hodsRef = collection(db, 'hods');
    let q;
    
    if (profile.role === 'super_admin') {
      if (selectedUnitId) {
        q = query(hodsRef, where('unitId', '==', selectedUnitId), orderBy('name', 'asc'));
      } else {
        // Don't fetch all HODs if no unit is selected to save resources
        setHods([]);
        setLoading(false);
        return;
      }
    } else {
      q = query(hodsRef, where('unitId', '==', profile.unitId), orderBy('name', 'asc'));
    }

    const unsubscribeHods = onSnapshot(q, (snapshot) => {
      setHods(snapshot.docs.map(doc => ({ ...doc.data() } as HOD)));
      setLoading(false);
    });

    // Fetch Units for Super Admin
    if (profile.role === 'super_admin') {
      const unitsRef = collection(db, 'units');
      const unsubscribeUnits = onSnapshot(unitsRef, (snapshot) => {
        setUnits(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Unit)));
      });
      return () => {
        unsubscribeHods();
        unsubscribeUnits();
      };
    }

    return unsubscribeHods;
  }, [profile]);

  const filteredHods = hods.filter(hod => 
    hod.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    hod.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    hod.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (hod.phone && hod.phone.includes(searchTerm))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingHOD) {
        await updateDoc(doc(db, 'hods', editingHOD.uid), formData);
        
        // Update Auth password if provided
        if (formData.password) {
          await fetch('/api/users/update-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid: editingHOD.uid, password: formData.password })
          });
        }
        
        toast.success('Cập nhật HOD thành công');
      } else {
        if (!formData.username || !formData.password) {
          toast.error('Vui lòng nhập Tên đăng nhập và Mật khẩu');
          return;
        }

        // Create Auth user via backend
        const response = await fetch('/api/users/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: formData.username,
            password: formData.password,
            email: formData.email,
            displayName: formData.name
          })
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.message || 'Lỗi khi tạo tài khoản');
        }

        const { uid } = await response.json();

        await setDoc(doc(db, 'hods', uid), {
          ...formData,
          uid: uid,
        });
        toast.success('Thêm HOD mới thành công');
      }
      setIsModalOpen(false);
      setEditingHOD(null);
      setFormData({ name: '', email: '', username: '', password: '', phone: '', department: '', role: 'hod', isActive: true, unitId: profile?.unitId || '' });
    } catch (error) {
      toast.error('Có lỗi xảy ra: ' + (error as Error).message);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const data = results.data as any[];
        let successCount = 0;
        let errorCount = 0;

        for (const row of data) {
          try {
            const email = row.Email || row.email;
            if (!email) continue;

            const username = row.Username || row.username || email.split('@')[0];
            const password = row.Password || row.password || '123456'; // Default password

            const newUid = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            await setDoc(doc(db, 'hods', newUid), {
              uid: newUid,
              unitId: profile?.unitId || 'system',
              name: row.Name || row.name || 'Unknown',
              email: email,
              username: username,
              password: password,
              phone: row.Phone || row.phone || '',
              department: row.Department || row.department || 'General',
              role: (row.Role || row.role || 'hod').toLowerCase() as Role,
              isActive: true,
            });
            successCount++;
          } catch (err) {
            errorCount++;
          }
        }
        toast.success(`Đã tải lên ${successCount} HOD. Lỗi: ${errorCount}`);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    });
  };

  const handleEdit = (hod: HOD) => {
    setEditingHOD(hod);
    setFormData({
      name: hod.name,
      email: hod.email,
      username: hod.username || '',
      password: '', // Don't show password
      phone: hod.phone || '',
      department: hod.department,
      role: hod.role,
      isActive: hod.isActive,
      unitId: hod.unitId,
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (uid: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa HOD này?')) {
      try {
        await deleteDoc(doc(db, 'hods', uid));
        toast.success('Đã xóa HOD');
      } catch (error) {
        toast.error('Lỗi khi xóa: ' + (error as Error).message);
      }
    }
  };

  const filteredUnits = units.filter(unit => 
    unit.name.toLowerCase().includes(unitSearchTerm.toLowerCase()) ||
    unit.id.toLowerCase().includes(unitSearchTerm.toLowerCase())
  );

  const selectedUnit = units.find(u => u.id === selectedUnitId);

  return (
    <div className="space-y-6">
      {profile?.role === 'super_admin' && !selectedUnitId ? (
        // Unit Selection View for Super Admin
        <div className="space-y-8">
          <header>
            <h2 className="text-3xl font-serif italic text-stone-900">Quản lý theo Đơn vị</h2>
            <p className="text-stone-500">Chọn một đơn vị để quản lý danh sách HODs.</p>
          </header>

          <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input 
                type="text" 
                placeholder="Tìm kiếm đơn vị theo tên hoặc mã..." 
                className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all"
                value={unitSearchTerm}
                onChange={(e) => setUnitSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <motion.button
              whileHover={{ y: -4 }}
              onClick={() => setSelectedUnitId('system')}
              className="bg-stone-900 text-white p-6 rounded-3xl border border-stone-800 shadow-lg text-left group"
            >
              <div className="w-12 h-12 rounded-2xl bg-stone-800 flex items-center justify-center mb-4 group-hover:bg-stone-700 transition-colors">
                <Shield size={24} />
              </div>
              <h3 className="text-xl font-bold">Hệ thống</h3>
              <p className="text-stone-400 text-sm mt-1">Quản trị viên cấp cao & Hệ thống</p>
            </motion.button>

            {filteredUnits.map((unit) => (
              <motion.button
                key={unit.id}
                whileHover={{ y: -4 }}
                onClick={() => {
                  setSelectedUnitId(unit.id);
                  setLoading(true);
                }}
                className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm hover:shadow-md transition-all text-left group"
              >
                <div className="w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center mb-4 text-stone-600 group-hover:bg-stone-900 group-hover:text-white transition-all">
                  <FileText size={24} />
                </div>
                <h3 className="text-xl font-bold text-stone-900">{unit.name}</h3>
                <p className="text-stone-500 text-sm mt-1">Mã đơn vị: {unit.id}</p>
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        // HOD Management View (for Unit Admin or selected unit for Super Admin)
        <>
          <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile?.role === 'super_admin' && (
                <button 
                  onClick={() => setSelectedUnitId(null)}
                  className="p-3 bg-stone-100 text-stone-600 rounded-xl hover:bg-stone-200 transition-colors"
                  title="Quay lại danh sách đơn vị"
                >
                  <Plus className="rotate-45" size={20} />
                </button>
              )}
              <div>
                <h2 className="text-3xl font-serif italic text-stone-900">
                  {selectedUnitId === 'system' ? 'Quản lý HODs Hệ thống' : `Quản lý HODs: ${selectedUnit?.name || 'Đơn vị'}`}
                </h2>
                <p className="text-stone-500">
                  {profile?.role === 'super_admin' ? `Đang quản lý danh sách nhân sự của ${selectedUnit?.name || 'đơn vị'}.` : 'Danh sách HODs của đơn vị.'}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="file"
                accept=".csv"
                className="hidden"
                ref={fileInputRef}
                onChange={handleFileUpload}
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="bg-stone-100 text-stone-600 px-4 py-3 rounded-xl hover:bg-stone-200 transition-all flex items-center gap-2"
              >
                <Upload size={18} />
                <span className="hidden sm:inline">Tải lên CSV</span>
              </button>
              <button 
                onClick={() => {
                  setEditingHOD(null);
                  setFormData({ 
                    name: '', 
                    email: '', 
                    username: '', 
                    password: '', 
                    phone: '', 
                    department: '', 
                    role: 'hod', 
                    isActive: true, 
                    unitId: selectedUnitId || profile?.unitId || '' 
                  });
                  setIsModalOpen(true);
                }}
                className="bg-stone-900 text-white px-6 py-3 rounded-xl hover:bg-stone-800 transition-all flex items-center gap-2 shadow-lg shadow-stone-200"
              >
                <UserPlus size={18} />
                <span>Thêm HOD mới</span>
              </button>
            </div>
          </header>

          <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input 
                type="text" 
                placeholder="Tìm kiếm theo tên, email, điện thoại hoặc bộ phận..." 
                className="w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {loading ? (
              <div className="col-span-full flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-stone-800"></div>
              </div>
            ) : filteredHods.length > 0 ? (
              filteredHods.map((hod) => (
                <motion.div 
                  layout
                  key={hod.uid}
                  className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm hover:shadow-md transition-shadow relative group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-600">
                      {hod.role === 'super_admin' || hod.role === 'unit_admin' ? <Shield size={24} /> : <UserIcon size={24} />}
                    </div>
                    <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => handleEdit(hod)} className="p-2 text-stone-400 hover:text-stone-900 transition-colors">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => handleDelete(hod.uid)} className="p-2 text-stone-400 hover:text-red-600 transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  
                  <h3 className="text-lg font-bold text-stone-900">{hod.name}</h3>
                  <p className="text-sm text-stone-500 mb-2">{hod.department}</p>
                  
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-stone-400">
                      <span className="font-bold uppercase tracking-wider">Email:</span>
                      <span className="truncate">{hod.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-stone-400">
                      <span className="font-bold uppercase tracking-wider">User:</span>
                      <span className="truncate">{hod.username || 'N/A'}</span>
                    </div>
                    {hod.phone && (
                      <div className="flex items-center gap-3">
                        <a 
                          href={`tel:${hod.phone}`}
                          className="flex items-center gap-1.5 text-xs text-stone-600 hover:text-stone-900 transition-colors bg-stone-50 px-2 py-1 rounded-lg"
                        >
                          <Phone size={14} />
                          {hod.phone}
                        </a>
                        <a 
                          href={`https://zalo.me/${hod.phone.replace(/\s/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 transition-colors bg-blue-50 px-2 py-1 rounded-lg"
                        >
                          <MessageSquare size={14} />
                          Zalo
                        </a>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        hod.role === 'super_admin' ? 'bg-red-50 text-red-600 border border-red-100' :
                        hod.role === 'unit_admin' ? 'bg-purple-50 text-purple-600 border border-purple-100' :
                        hod.role === 'director' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                        'bg-stone-50 text-stone-600 border border-stone-100'
                      }`}>
                        {hod.role.replace('_', ' ')}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        hod.isActive ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-red-50 text-red-600 border border-red-100'
                      }`}>
                        {hod.isActive ? 'Đang trực' : 'Tạm nghỉ'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="col-span-full py-20 text-center text-stone-400 italic">
                Không tìm thấy HOD nào phù hợp trong đơn vị này.
              </div>
            )}
          </div>
        </>
      )}

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl relative z-10 overflow-hidden"
            >
              <form onSubmit={handleSubmit} className="p-8">
                <h3 className="text-2xl font-serif italic text-stone-900 mb-6">
                  {editingHOD ? 'Chỉnh sửa HOD' : 'Thêm HOD mới'}
                </h3>
                
                <div className="space-y-4">
                  {profile?.role === 'super_admin' && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Đơn vị</label>
                      <select 
                        required
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                        value={formData.unitId}
                        onChange={(e) => setFormData({ ...formData, unitId: e.target.value })}
                      >
                        <option value="">Chọn đơn vị</option>
                        <option value="system">Hệ thống</option>
                        {units.map(u => (
                          <option key={u.id} value={u.id}>{u.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Họ và tên</label>
                    <input 
                      required
                      type="text" 
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Tên đăng nhập</label>
                      <input 
                        required
                        disabled={!!editingHOD}
                        type="text" 
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200 disabled:opacity-50"
                        value={formData.username}
                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                        placeholder="Ví dụ: nva_frontoffice"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">
                        {editingHOD ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu'}
                      </label>
                      <input 
                        required={!editingHOD}
                        type="password" 
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Email</label>
                      <input 
                        required
                        type="email" 
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Điện thoại</label>
                      <input 
                        type="tel" 
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Bộ phận</label>
                    <input 
                      required
                      type="text" 
                      className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Vai trò</label>
                      <select 
                        className="w-full px-4 py-3 bg-stone-50 border border-stone-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-200"
                        value={formData.role}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value as Role })}
                      >
                        <option value="hod">HOD</option>
                        <option value="director">Giám đốc</option>
                        <option value="unit_admin">Admin Đơn vị</option>
                        {profile?.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-widest text-stone-500 mb-1">Trạng thái</label>
                      <div className="flex items-center h-[50px]">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            className="sr-only peer"
                            checked={formData.isActive}
                            onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                          />
                          <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-stone-900"></div>
                          <span className="ml-3 text-sm font-medium text-stone-600">{formData.isActive ? 'Đang trực' : 'Tạm nghỉ'}</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="mt-8 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-3 text-stone-600 font-bold hover:bg-stone-50 rounded-xl transition-colors"
                  >
                    Hủy
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-3 bg-stone-900 text-white font-bold rounded-xl hover:bg-stone-800 transition-colors shadow-lg shadow-stone-200"
                  >
                    {editingHOD ? 'Lưu thay đổi' : 'Thêm mới'}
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
