import React from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';
import { LEGAL_POLICY_VERSIONS } from '../../types/account';

interface LegalPolicyModalProps {
  open: boolean;
  initialTab?: 'terms' | 'privacy';
  onClose: () => void;
}

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  open,
  initialTab = 'terms',
  onClose,
}) => {
  const [tab, setTab] = React.useState<'terms' | 'privacy'>(initialTab);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {tab === 'terms' ? (
              <FileText className="w-5 h-5 text-[#176B57]" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#176B57]" />
            )}
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tab === 'terms' ? 'Điều khoản sử dụng' : 'Chính sách bảo mật dữ liệu'}
              </h3>
              <p className="text-xs text-slate-500">
                LYNA NUTRITION · Phiên bản {tab === 'terms' ? LEGAL_POLICY_VERSIONS.TERMS : LEGAL_POLICY_VERSIONS.PRIVACY}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'terms'
                ? 'border-[#176B57] text-[#176B57]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Điều khoản sử dụng
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'privacy'
                ? 'border-[#176B57] text-[#176B57]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Chính sách bảo mật
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-sm text-slate-700 space-y-3.5 leading-relaxed">
          {tab === 'terms' ? (
            <>
              <p>
                <strong>1. Phạm vi công cụ:</strong> LYNA NUTRITION là công cụ hỗ trợ theo dõi dinh dưỡng,
                xây dựng thực đơn và quản lý hồ sơ khách hàng phục vụ tư vấn sức khỏe chủ động. Ứng dụng
                <strong> không thay thế chẩn đoán, điều trị hay chỉ định y khoa</strong> của bác sĩ.
              </p>
              <p>
                <strong>2. Trách nhiệm chủ tài khoản:</strong> Người sở hữu tài khoản chịu trách nhiệm bảo mật
                thông tin đăng nhập, sử dụng mật khẩu mạnh và đảm bảo đã nhận được sự đồng ý của khách hàng
                trước khi tạo và lưu trữ hồ sơ dinh dưỡng của họ.
              </p>
              <p>
                <strong>3. Chế độ khách và đồng bộ trực tuyến:</strong> Người dùng chưa đăng nhập vẫn có thể sử
                dụng công cụ ở chế độ khách (lưu cục bộ trên trình duyệt). Tính năng quản lý nhiều hồ sơ khách
                hàng và đồng bộ giữa các thiết bị yêu cầu tài khoản đã xác thực.
              </p>
              <p>
                <strong>4. Quyền kiểm soát dữ liệu:</strong> Bạn có quyền xuất sao lưu JSON/CSV, lưu trữ hoặc xóa
                hồ sơ khách hàng bất cứ lúc nào, cũng như gửi yêu cầu xóa tài khoản trong mục Quản lý tài khoản.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong>1. Dữ liệu thu thập tối thiểu:</strong> Hệ thống chỉ lưu các thông tin phục vụ trực tiếp
                cho tài khoản (họ tên, email, số điện thoại tùy chọn) và dữ liệu dinh dưỡng bạn chủ động nhập cho
                từng hồ sơ khách hàng (chỉ số nhân trắc, mục tiêu, nhật ký bữa ăn, nước uống, thực đơn, ghi chú và
                trạng thái đồng ý xử lý dữ liệu).
              </p>
              <p>
                <strong>2. Cô lập dữ liệu nghiêm ngặt (Row Level Security):</strong> Mọi bảng dữ liệu riêng tư đều
                được bảo vệ bằng phân quyền mức dòng (RLS) gắn chặt với danh tính tài khoản đã xác thực. Tài khoản
                này không thể xem, thêm, sửa hay xóa hồ sơ khách hàng của tài khoản khác.
              </p>
              <p>
                <strong>3. Bảo vệ thiết bị dùng chung:</strong> Khi đăng xuất, ứng dụng tự động xóa dữ liệu phiên
                tạm của tài khoản khỏi bộ nhớ phiên trình duyệt để tránh lộ thông tin sang người dùng kế tiếp.
              </p>
              <p>
                <strong>4. Quyền rút lại đồng ý và xóa dữ liệu:</strong> Bạn có thể cập nhật trạng thái đồng ý của
                từng khách hàng, xóa vĩnh viễn từng hồ sơ khách hàng hoặc gửi yêu cầu xóa tài khoản cùng toàn bộ dữ
                liệu liên quan.
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
