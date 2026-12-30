import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Youtube, Check, Calendar, Layers, Sparkles } from 'lucide-react';
import { BrandMark } from '@/components/layout/Sidebar';
import { useAuth } from '@/hooks/useAuth';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [youtubeUrl, setYoutubeUrl] = React.useState('');

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = youtubeUrl.trim();
    const target = isAuthenticated ? '/courses/create' : '/signup';
    if (trimmed) {
      navigate(`${target}?url=${encodeURIComponent(trimmed)}`);
    } else {
      navigate(target);
    }
  };

  return (
    <div className="min-h-screen bg-background text-ink-black flex flex-col">
      {/* Top Navigation */}
      <header className="w-full border-b border-border bg-paper-white-2">
        <nav
          aria-label="Landing navigation"
          className="page-container flex h-16 items-center justify-between gap-4"
        >
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark />
            <span className="text-[18px] font-medium tracking-[-0.02em] text-ink-black">
              Vitamin
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-control bg-highlighter-yellow px-4 text-[14px] font-medium text-ink-black border border-ink-black-4/20 hover:bg-primary-accent-hover transition-colors"
              >
                Open dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-10 items-center px-3.5 rounded-control text-[15px] font-normal text-ink-black-3 hover:text-ink-black hover:bg-paper-white-5 transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex h-10 items-center justify-center rounded-control bg-highlighter-yellow px-4 text-[14px] font-medium text-ink-black border border-ink-black-4/20 hover:bg-primary-accent-hover transition-colors"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="page-container pt-14 pb-12 sm:pt-20 sm:pb-16">
          <div className="max-w-[780px] mx-auto text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-white-3 border border-ink-black-4/15 px-3 py-1 text-[13px] font-medium text-ink-black-4 mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Structured YouTube learning
            </span>

            <h1 className="text-[34px] sm:text-[45px] font-normal leading-[1.08] tracking-[-0.025em] text-ink-black text-balance">
              Turn educational YouTube courses into daily learning journeys
            </h1>

            <p className="mt-5 text-[17px] sm:text-[18px] font-normal leading-[1.55] text-ink-black-3 max-w-[580px] mx-auto">
              Paste a course or playlist link. Vitamin breaks long videos into focused topics,
              schedules them into daily sessions, and checks your recall along the way.
            </p>

            {/* Primary URL Action */}
            <form
              onSubmit={handleStart}
              className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-[600px] mx-auto"
            >
              <div className="relative flex-1">
                <Youtube className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-black-3" />
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtube.com/playlist?list=..."
                  aria-label="YouTube course URL"
                  className="block h-12 w-full rounded-control border border-border bg-paper-white pl-11 pr-4 text-[15px] text-ink-black placeholder:text-ink-black-3/65 hover:border-border-strong focus:border-ink-black-4 focus:outline-none focus:ring-2 focus:ring-highlighter-yellow/80 transition-colors"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-control bg-highlighter-yellow px-6 text-[15px] font-medium text-ink-black border border-ink-black-4/20 hover:bg-primary-accent-hover transition-colors"
              >
                Create journey
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <p className="mt-3.5 text-[13px] text-ink-black-3">
              Free to start with Google sign-in. No playlist downloads required.
            </p>
          </div>
        </section>

        {/* How it works — Numeral → Kicker → Body */}
        <section className="page-container py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {[
              {
                num: '01',
                kicker: 'Paste a URL',
                icon: Youtube,
                body: 'Drop in any educational YouTube video or playlist link you have been meaning to finish.',
              },
              {
                num: '02',
                kicker: 'Structured topics',
                icon: Layers,
                body: 'Vitamin groups the material into clear, bite-sized topics with realistic durations.',
              },
              {
                num: '03',
                kicker: 'Daily cadence',
                icon: Calendar,
                body: 'Follow a calm daily schedule with progress tracking and quick recall checks.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="card p-6 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[13px] font-medium text-ink-black-4">
                      {step.num}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-paper-white-3 text-ink-black-4">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                  </div>
                  <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink-black mt-1">
                    {step.kicker}
                  </h2>
                  <p className="text-[15px] leading-[1.55] text-ink-black-3">{step.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Quiet Editorial Preview Strip */}
        <section className="page-container py-8 pb-16">
          <div className="card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8 bg-paper-white">
            <div className="max-w-md space-y-3">
              <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-black-4">
                Built for consistency
              </span>
              <h2 className="text-[26px] sm:text-[30px] font-normal leading-[1.12] tracking-[-0.02em] text-ink-black">
                Finish the courses you start
              </h2>
              <p className="text-[15px] leading-[1.6] text-ink-black-3">
                Instead of bookmarking a 12-hour lecture and never opening it again, study one
                manageable segment each day and actually retain what you learn.
              </p>
              <ul className="pt-2 space-y-2 text-[14px] text-ink-black">
                {[
                  'Pick your daily study minutes and active days',
                  'Track completed topics across every course',
                  'Keep all your learning journeys in one quiet workspace',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-highlighter-yellow text-ink-black-4">
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="w-full lg:max-w-[460px] rounded-card border border-border bg-paper-white-5 p-4 space-y-2.5">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[12px] font-medium text-ink-black-3">
                  Example daily plan
                </span>
                <span className="text-[12px] font-mono text-ink-black-4">Day 03 · 35 min</span>
              </div>
              {[
                { label: '01 · Foundations & key mental models', meta: '12 min', done: true },
                { label: '02 · Core workflow walkthrough', meta: '15 min', done: true },
                { label: '03 · Short recall assessment', meta: '8 min', done: false },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-3 rounded-control border border-border bg-paper-white px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={
                        row.done
                          ? 'flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-black-4 text-paper-white'
                          : 'h-5 w-5 shrink-0 rounded-full border border-border-strong'
                      }
                    >
                      {row.done && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <span className="text-[14px] text-ink-black truncate">{row.label}</span>
                  </div>
                  <span className="text-[12px] font-mono text-ink-black-3 shrink-0">
                    {row.meta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-paper-white-2">
        <div className="page-container py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[14px] text-ink-black-3">
          <div className="flex items-center gap-2">
            <BrandMark size="sm" />
            <span className="font-medium text-ink-black">Vitamin</span>
            <span>· Learn daily.</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-ink-black transition-colors">
              Sign in
            </Link>
            <Link to="/signup" className="hover:text-ink-black transition-colors">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
