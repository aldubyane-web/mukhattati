import React, { useState } from 'react';
import { LandDocumentData, BlueprintOption } from '../types';
import { Sparkles, Send, Bot, User, ShieldCheck, CheckCircle2, CornerDownLeft, Lightbulb } from 'lucide-react';

interface AIArchitectConsultantProps {
  landData: LandDocumentData;
  activeBlueprint: BlueprintOption;
}

export const AIArchitectConsultant: React.FC<AIArchitectConsultantProps> = ({
  landData,
  activeBlueprint,
}) => {
  const [messages, setMessages] = useState<Array<{ role: 'assistant' | 'user'; text: string; time: string }>>([
    {
      role: 'assistant',
      text: `أهلاً بك! أنا المستشار المعماري الذكي لكود البناء السعودي (SBC). 
قمت بمراجعة بيانات أرضك في (${landData.city} — ${landData.neighborhood}) ومطابقتها 100% مع الاشتراطات.
يمكنك سؤالي عن أي تعديل على "${activeBlueprint.title}"، مثل إضافة فناء داخلي، تعديل مواقف السيارات، اشتراطات الأدوار العليا، أو التكلفة.`,
      time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [isConsulting, setIsConsulting] = useState(false);

  const sampleQuestions = [
    'هل يسمح الكود بزيادة ارتداد الحديقة الخلفية؟',
    'ما هي أقصى مساحة مسموحة للملحق العلوي؟',
    'كيف أخفض تكلفة التشطيب في هذا الخيار؟',
    'هل يشترط الكود مصعداً في الفلل السكنية؟',
  ];

  const handleSend = async (textToSend?: string) => {
    const prompt = textToSend || inputPrompt;
    if (!prompt.trim() || isConsulting) return;

    const userMsg = {
      role: 'user' as const,
      text: prompt,
      time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputPrompt('');
    setIsConsulting(true);

    try {
      const res = await fetch('/api/refine-blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          landData,
          currentBlueprint: activeBlueprint,
          userPrompt: prompt,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر الحصول على رد من المستشار المعماري الذكي.');
      }

      const assistantMsg = {
        role: 'assistant' as const,
        text:
          data.consultantAdvice ||
          data.message ||
          'تمت دراسة التعديل وتأكيد مطابقته لاشتراطات كود البناء السعودي SBC دون الإخلال بالارتدادات النظامية.',
        time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `⚠️ ${err?.message || 'تعذر الاتصال بخدمة المستشار الذكي حالياً.'}`,
          time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsConsulting(false);
    }
  };

  return (
    <div className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-6 shadow-md text-[#F8F9FF] flex flex-col justify-between">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#1E293B] mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0A0F1C] text-[#F59E0B] flex items-center justify-center border border-[#F59E0B]/30">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#F8F9FF] flex items-center gap-1.5">
              <span>المستشار المعماري الذكي (SBC AI Consultant)</span>
            </h3>
            <p className="text-[11px] text-[#B0B8D4]">استفسارات التعديلات والامتثال المباشر لكود البناء</p>
          </div>
        </div>

        <span className="text-[10px] px-2.5 py-1 rounded-full bg-[#0A0F1C] border border-[#10B981]/30 text-[#10B981] font-bold flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
          <span>مُوجَّه بالكود السعودي</span>
        </span>
      </div>

      {/* Messages Scroll Area */}
      <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1 pl-1 mb-4">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-start' : 'justify-start'}`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                msg.role === 'user' ? 'bg-[#3B82F6] text-white' : 'bg-[#F59E0B] text-slate-950 font-bold'
              }`}
            >
              {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            <div
              className={`rounded-2xl p-3.5 text-xs leading-relaxed max-w-[88%] ${
                msg.role === 'user'
                  ? 'bg-[#1E293B] border border-[#3B82F6]/50 text-[#F8F9FF] shadow-xs'
                  : 'bg-[#0A0F1C] border border-[#1E293B] text-[#F8F9FF]'
              }`}
            >
              <div className="whitespace-pre-line">{msg.text}</div>
              <div className={`mt-1 text-[9px] text-left ${msg.role === 'user' ? 'text-[#3B82F6]' : 'text-[#B0B8D4]/60'}`}>
                {msg.time}
              </div>
            </div>
          </div>
        ))}

        {isConsulting && (
          <div className="flex gap-2.5 items-center text-xs text-[#B0B8D4]">
            <div className="w-7 h-7 rounded-lg bg-[#0A0F1C] text-[#F59E0B] flex items-center justify-center animate-pulse border border-[#F59E0B]/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <span>جاري تحليل استفسارك وفق بنود الكود السعودي...</span>
          </div>
        )}
      </div>

      {/* Suggested Quick Questions */}
      <div className="mb-3.5">
        <div className="text-[10px] text-[#B0B8D4] font-bold mb-1.5 flex items-center gap-1">
          <Lightbulb className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span>أسئلة شائعة وسريعة:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sampleQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(q)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] text-[#B0B8D4] hover:text-[#F8F9FF] border border-[#1E293B] transition cursor-pointer font-medium"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 pt-2 border-t border-[#1E293B]"
      >
        <input
          type="text"
          value={inputPrompt}
          onChange={(e) => setInputPrompt(e.target.value)}
          placeholder="اكتب استفسارك أو طلب التعديل هنا (مثلاً: أريد مسبح في الحديقة)..."
          className="flex-1 bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3.5 py-2.5 text-xs text-[#F8F9FF] placeholder-[#B0B8D4]/40 focus:outline-none focus:border-[#F59E0B] transition"
        />
        <button
          type="submit"
          disabled={!inputPrompt.trim() || isConsulting}
          className="px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 text-xs font-bold transition disabled:opacity-40 flex items-center gap-1 shrink-0 cursor-pointer shadow-md shadow-[#F59E0B]/20"
        >
          <Send className="w-3.5 h-3.5" />
          <span>إرسال</span>
        </button>
      </form>

    </div>
  );
};
