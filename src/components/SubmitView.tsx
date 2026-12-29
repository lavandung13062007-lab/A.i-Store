import React, { useRef, useState } from 'react';
import { submitCommunityApp } from '../lib/dataService';
import { FACEBOOK_GROUP_URL, SCHEMA_LIMITS } from '../types';
import { SolidFacebookIcon } from './SolidIcons';

interface SubmitViewProps {
  onTripleTapAdmin: () => void;
}

export function SubmitView({ onTripleTapAdmin }: SubmitViewProps) {
  const [appUrl, setAppUrl] = useState('');
  const [zaloPhone, setZaloPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  function handleSecretTap() {
    const now = Date.now();
    if (now - lastTapRef.current > 1800) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;

    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      onTripleTapAdmin();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitCommunityApp(appUrl, zaloPhone);
      setSubmitted(true);
      setAppUrl('');
      setZaloPhone('');
    } catch (err) {
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          setError(parsed.error || 'Không thể gửi lúc này.');
        } catch {
          setError(err.message);
        }
      } else {
        setError('Không thể gửi lúc này.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-96px)] flex flex-col">
      {/* Top spacer to keep form vertically centered */}
      <div className="flex-1" />

      <div className="w-full max-w-md mx-auto">
        {submitted ? (
          <p className="text-center text-[15px] leading-relaxed text-[#E5E7EB] px-4">
            Ứng dụng của bạn sẽ được đăng trong vòng 30 phút đến 1 tiếng, hiếm khi lâu hơn trừ khi
            ứng dụng của bạn còn thiếu thông tin cơ bản
          </p>
        ) : (
          <div className="space-y-6">
            <div className="text-center space-y-2 px-2">
              <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-white leading-tight">
                Đăng mọi sản phẩm của bạn đi nào!
              </h1>
              <p className="text-[15px] text-[#8E95A2]">
                Để nhiều người biết đến
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
            <input
              id="submit-app-url"
              type="text"
              inputMode="url"
              required
              maxLength={SCHEMA_LIMITS.URL_MAX}
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              placeholder="Link ứng dụng (https://...)"
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#14161C] text-[15px] text-white placeholder:text-[#6B7280] focus:outline-none focus:bg-[#1B1E27] focus:ring-2 focus:ring-[#2563EB]/50 transition-colors"
            />

            <input
              id="submit-zalo-phone"
              type="tel"
              inputMode="tel"
              required
              maxLength={SCHEMA_LIMITS.ZALO_MAX}
              value={zaloPhone}
              onChange={(e) => setZaloPhone(e.target.value)}
              placeholder="Số Zalo"
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#14161C] text-[15px] text-white placeholder:text-[#6B7280] focus:outline-none focus:bg-[#1B1E27] focus:ring-2 focus:ring-[#2563EB]/50 transition-colors"
            />

            {error && (
              <p className="text-xs text-red-400 px-1">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[15px] font-semibold disabled:opacity-60 transition-colors active:scale-[0.99]"
            >
              {submitting ? 'Đang gửi...' : 'Đăng app'}
            </button>
          </form>
          </div>
        )}

        <div className="pt-5 flex justify-center">
          <a
            href={FACEBOOK_GROUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-2xl bg-[#14161C] hover:bg-[#1C202B] text-[#E5E7EB] hover:text-white text-[13px] font-semibold transition-colors active:scale-[0.98]"
          >
            <SolidFacebookIcon className="w-4 h-4 text-[#3B82F6]" />
            <span>Vào cộng đồng Facebook</span>
          </a>
        </div>
      </div>

      {/* Invisible space below the form — tap 3 times consecutively to open Admin */}
      <button
        type="button"
        onClick={handleSecretTap}
        aria-label=" "
        className="flex-1 w-full min-h-[140px] cursor-default bg-transparent focus:outline-none"
      />
    </div>
  );
}
