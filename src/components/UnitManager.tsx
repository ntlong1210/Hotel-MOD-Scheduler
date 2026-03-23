import { useState, useEffect } from 'react';
import { collection, query, onSnapshot, addDoc, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Unit } from '../types';
import { Plus, Edit2, Trash2, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';

export default function UnitManager() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: '', address: '' });

  useEffect(() => {
    const q = query(collection(db, 'units'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const unitList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Unit));
      setUnits(unitList);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'units'), {
        name: formData.name,
        address: formData.address,
        isActive: true,
        createdAt: Date.now()
      });
      setFormData({ name: '', address: '' });
      setIsAdding(false);
      toast.success('Đã thêm đơn vị mới');
    } catch (error) {
      toast.error('Lỗi khi thêm đơn vị');
    }
  };

  const handleUpdate = async (id: string) => {
    try {
      await updateDoc(doc(db, 'units', id), {
        name: formData.name,
        address: formData.address
      });
      setEditingId(null);
      toast.success('Đã cập nhật đơn vị');
    } catch (error) {
      toast.error('Lỗi khi cập nhật');
    }
  };

  const toggleStatus = async (unit: Unit) => {
    try {
      await updateDoc(doc(db, 'units', unit.id), {
        isActive: !unit.isActive
      });
      toast.success('Đã thay đổi trạng thái');
    } catch (error) {
      toast.error('Lỗi khi thay đổi trạng thái');
    }
  };

  if (loading) return <div className="p-8 text-center">Đang tải...</div>;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-serif italic text-stone-900">Quản lý Đơn vị</h1>
          <p className="text-stone-500">Tạo và quản lý các khách sạn/đơn vị trong hệ thống.</p>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="bg-stone-900 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-stone-800 transition-colors"
        >
          <Plus size={20} /> Thêm Đơn vị
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleAdd} className="bg-white p-6 rounded-2xl shadow-sm mb-8 border border-stone-100">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <input
              type="text"
              placeholder="Tên đơn vị"
              required
              className="p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
            />
            <input
              type="text"
              placeholder="Địa chỉ"
              className="p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
              value={formData.address}
              onChange={e => setFormData({ ...formData, address: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 text-stone-500"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="bg-stone-900 text-white px-6 py-2 rounded-xl"
            >
              Lưu
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-stone-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-stone-50 border-bottom border-stone-100">
            <tr>
              <th className="p-4 font-medium text-stone-500">Tên Đơn vị</th>
              <th className="p-4 font-medium text-stone-500">Địa chỉ</th>
              <th className="p-4 font-medium text-stone-500">Trạng thái</th>
              <th className="p-4 font-medium text-stone-500 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {units.map(unit => (
              <tr key={unit.id} className="hover:bg-stone-50/50 transition-colors">
                <td className="p-4">
                  {editingId === unit.id ? (
                    <input
                      type="text"
                      className="w-full p-2 bg-stone-50 rounded-lg border-none"
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                    />
                  ) : (
                    <span className="font-medium text-stone-900">{unit.name}</span>
                  )}
                </td>
                <td className="p-4 text-stone-600">
                  {editingId === unit.id ? (
                    <input
                      type="text"
                      className="w-full p-2 bg-stone-50 rounded-lg border-none"
                      value={formData.address}
                      onChange={e => setFormData({ ...formData, address: e.target.value })}
                    />
                  ) : (
                    unit.address || '-'
                  )}
                </td>
                <td className="p-4">
                  <button
                    onClick={() => toggleStatus(unit)}
                    className={`px-3 py-1 rounded-full text-xs font-medium ${
                      unit.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'
                    }`}
                  >
                    {unit.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                  </button>
                </td>
                <td className="p-4 text-right">
                  <div className="flex justify-end gap-2">
                    {editingId === unit.id ? (
                      <>
                        <button onClick={() => handleUpdate(unit.id)} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg">
                          <Check size={18} />
                        </button>
                        <button onClick={() => setEditingId(null)} className="p-2 text-stone-400 hover:bg-stone-100 rounded-lg">
                          <X size={18} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(unit.id);
                            setFormData({ name: unit.name, address: unit.address || '' });
                          }}
                          className="p-2 text-stone-400 hover:bg-stone-100 rounded-lg"
                        >
                          <Edit2 size={18} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
