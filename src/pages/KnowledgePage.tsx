import React from 'react';
import { BookOpen, Info } from 'lucide-react';
import { KNOWLEDGE_ARTICLES } from '../data/knowledge';

export const KnowledgePage: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-start gap-3">
        <BookOpen className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Thư viện kiến thức dinh dưỡng cơ bản
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Tổng hợp ngắn gọn các khái niệm nền tảng giúp bạn hiểu đúng về chỉ số cơ thể, đa lượng và mục tiêu dinh dưỡng an toàn. Nội dung không dùng để tự chẩn đoán bệnh lý.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {KNOWLEDGE_ARTICLES.map((article) => (
          <article
            key={article.id}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between"
          >
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57]">
                {article.category}
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-2.5">{article.title}</h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                {article.summary}
              </p>

              <ul className="mt-3 space-y-2 text-xs sm:text-sm text-slate-700 list-disc pl-4">
                {article.bullets.map((b, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {b}
                  </li>
                ))}
              </ul>
            </div>

            {article.caution && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
                <Info className="w-4 h-4 text-[#C76C58] shrink-0 mt-0.5" />
                <span>{article.caution}</span>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
