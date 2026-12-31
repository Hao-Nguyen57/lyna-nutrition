import React, { useCallback, useEffect, useState } from 'react';
import { Pin, Plus, StickyNote, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase/client';
import {
  addCustomerNote,
  deleteCustomerNote,
  listCustomerNotes,
  updateCustomerNote,
} from '../../services/customerRepository';
import {
  CustomerListItem,
  CustomerNoteCategory,
  CustomerNoteRecord,
} from '../../types/customer';

interface CustomerNotesModalProps {
  customer: CustomerListItem | null;
  onClose: () => void;
}

const NOTE_CATEGORIES: Array<{ id: CustomerNoteCategory; label: string }> = [
  { id: 'consultation', label: 'Tư vấn' },
  { id: 'general', label: 'Ghi chú chung' },
  { id: 'goal', label: 'Mục tiêu' },
  { id: 'allergy', label: 'Dị ứng / Khẩu vị' },
  { id: 'product', label: 'Sản phẩm Lyna' },
];

export const CustomerNotesModal: React.FC<CustomerNotesModalProps> = ({ customer, onClose }) => {
  const { user } = useAuth();
  const [notes, setNotes] = useState<CustomerNoteRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<CustomerNoteCategory>('consultation');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !customer) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listCustomerNotes(client, customer.id);
      setNotes(list);
    } catch {
      setErrorMsg('Không thể tải ghi chú của khách hàng.');
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    if (customer) {
      setContent('');
      void loadNotes();
    }
  }, [customer, loadNotes]);

  if (!customer) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client || !user || !content.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await addCustomerNote(client, customer.id, user.id, category, content);
      setNotes((prev) => [created, ...prev]);
      setContent('');
    } catch {
      setErrorMsg('Không thể lưu ghi chú mới.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async (note: CustomerNoteRecord) => {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const updated = await updateCustomerNote(client, note.id, { pinned: !note.pinned });
      setNotes((prev) =>
        prev
          .map((n) => (n.id === note.id ? updated : n))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      setErrorMsg('Không thể cập nhật trạng thái ghim.');
    }
  };

  const handleDelete = async (noteId: string) => {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      await deleteCustomerNote(client, noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch {
      setErrorMsg('Không thể xóa ghi chú.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote className="w-5 h-5 text-[#176B57]" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Ghi chú theo dõi · {customer.fullName}
              </h3>
              <p className="text-xs text-slate-500">{customer.customerCode}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-slate-100 bg-[#F3F6F5]/60 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CustomerNoteCategory)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              {NOTE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-slate-500">
              Chỉ ghi thông tin theo dõi dinh dưỡng cần thiết.
            </span>
          </div>
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập ghi chú buổi tư vấn, phản hồi khẩu vị hoặc tiến độ..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
            />
            <button
              type="submit"
              disabled={saving || !content.trim()}
              className="px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold inline-flex items-center gap-1 self-end disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Lưu
            </button>
          </div>
          {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <p className="text-xs text-slate-500 text-center py-8">Đang tải ghi chú...</p>
          ) : notes.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              Chưa có ghi chú nào cho khách hàng này.
            </p>
          ) : (
            notes.map((note) => (
              <div
                key={note.id}
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  note.pinned
                    ? 'bg-amber-50/60 border-amber-200'
                    : 'bg-white border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                      {NOTE_CATEGORIES.find((c) => c.id === note.category)?.label ?? note.category}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(note.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(note)}
                      className={`p-1 rounded-lg ${
                        note.pinned
                          ? 'text-amber-600 bg-amber-100'
                          : 'text-slate-400 hover:bg-slate-100'
                      }`}
                      title={note.pinned ? 'Bỏ ghim' : 'Ghim ghi chú'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id)}
                      className="p-1 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Xóa ghi chú"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
