import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  FolderKanban,
  Github,
  ListChecks,
  Menu,
  Users,
  X,
} from 'lucide-react';

interface LandingPageProps {
  onLogin: () => void;
  onRegister: () => void;
}

const features = [
  {
    icon: FolderKanban,
    title: 'Project Management',
    desc: 'Register repositories, track ownership, default branches, original folder dates, and archive or duplicate projects cleanly.',
  },
  {
    icon: ListChecks,
    title: 'Task & Milestone Tracking',
    desc: 'Organize work across List, drag-and-drop Kanban, and Table views with automatic progress calculation.',
  },
  {
    icon: Users,
    title: 'Team Collaboration',
    desc: 'Separate Admin and Member workspaces with shared Team Projects, task discussions, and validated @mentions.',
  },
  {
    icon: Github,
    title: 'GitHub Integration',
    desc: 'Inspect live repository metadata, commits, pull requests, branches, and contributors directly inside RepoPulse.',
  },
  {
    icon: CalendarDays,
    title: 'Weekly Team Projects',
    desc: 'Automatic Saturday–Friday reporting weeks in Asia/Kolkata with member-wise project creation history.',
  },
  {
    icon: CalendarDays,
    title: 'Calendar & Scheduling',
    desc: 'Month, Week, and Day views for project deadlines, task due dates, and key delivery milestones.',
  },
  {
    icon: BarChart3,
    title: 'Reports & Analytics',
    desc: 'Live MongoDB status breakdowns, monthly registration charts, and one-click CSV exports.',
  },
  {
    icon: Bell,
    title: 'Smart Notifications',
    desc: 'Real-time Socket.IO updates and recipient-scoped notifications for mentions, assignments, and uploads.',
  },
];

const steps = [
  { n: '01', title: 'Create your workspace', desc: 'Sign in or register your account with secure JWT authentication.' },
  { n: '02', title: 'Add team members', desc: 'Invite your team and manage Admin or Member permissions.' },
  { n: '03', title: 'Manage projects & tasks', desc: 'Link GitHub repositories, upload deliverables, and assign tasks.' },
  { n: '04', title: 'Track progress together', desc: 'Monitor weekly reports, activity timelines, and live updates.' },
];

export default function LandingPage({ onLogin, onRegister }: LandingPageProps) {
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setProgress(Math.min(100, (y / max) * 100));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll('.lp-reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="lp-root" id="home">
      <div className="lp-progress" style={{ width: `${progress}%` }} aria-hidden="true" />

      <header className={`lp-nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="lp-nav-inner">
          <a href="#home" className="brand" style={{ textDecoration: 'none' }}>
            <div className="brand-mark">
              <Activity size={20} strokeWidth={2.5} />
            </div>
            <span>
              repo<span className="brand-blue">pulse</span>
            </span>
          </a>

          <nav className={`lp-links ${menuOpen ? 'open' : ''}`}>
            <a href="#home" onClick={() => setMenuOpen(false)}>Home</a>
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How It Works</a>
            <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          </nav>

          <div className="lp-nav-actions">
            <button type="button" className="secondary-button lp-btn-sm" onClick={onLogin}>
              Sign In
            </button>
            <button type="button" className="primary-button lp-btn-sm" onClick={onRegister}>
              Get Started
            </button>
            <button
              type="button"
              className="icon-button lp-menu-btn"
              aria-label="Toggle navigation"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-blob lp-blob-1" aria-hidden="true" />
          <div className="lp-hero-blob lp-blob-2" aria-hidden="true" />
          <div className="lp-container lp-hero-content">
            <div className="eyebrow lp-fade-in">Calm, Focused Team Workspace</div>
            <h1 className="lp-hero-title lp-fade-in-delay-1">
              Your Team. Your Projects.
              <br />
              <em>One Powerful Workspace.</em>
            </h1>
            <p className="lp-hero-sub lp-fade-in-delay-2">
              Bring GitHub repositories, tasks, milestones, deliverables, and weekly team reporting together in one refined platform built for modern engineering teams.
            </p>
            <div className="lp-hero-ctas lp-fade-in-delay-3">
              <button type="button" className="primary-button lp-cta" onClick={onRegister}>
                Get Started Free <ArrowRight size={16} />
              </button>
              <a href="#features" className="secondary-button lp-cta" style={{ textDecoration: 'none' }}>
                Explore Features
              </a>
            </div>
          </div>
        </section>

        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head lp-reveal">
              <div className="eyebrow">Features</div>
              <h2>Everything your team needs to stay in sync</h2>
              <p>Thoughtful tools designed to replace scattered spreadsheets, chats, and status docs.</p>
            </div>
            <div className="lp-features-grid">
              {features.map((f, i) => (
                <article
                  key={f.title}
                  className="lp-feature-card lp-reveal"
                  style={{ transitionDelay: `${(i % 4) * 60}ms` }}
                >
                  <div className="lp-feature-icon">
                    <f.icon size={19} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="lp-section lp-section-alt">
          <div className="lp-container">
            <div className="lp-section-head lp-reveal">
              <div className="eyebrow">How It Works</div>
              <h2>From setup to live visibility in minutes</h2>
            </div>
            <div className="lp-steps-grid">
              {steps.map((st, i) => (
                <div key={st.n} className="lp-step-card lp-reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                  <span className="lp-step-num">{st.n}</span>
                  <h3>{st.title}</h3>
                  <p>{st.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="about" className="lp-section">
          <div className="lp-container lp-why-grid">
            <div className="lp-reveal">
              <div className="eyebrow">Why RepoPulse</div>
              <h2>Clarity for Admins, focus for Members</h2>
              <p style={{ color: 'var(--muted)', lineHeight: 1.7, marginTop: 12 }}>
                RepoPulse connects directly to MongoDB Atlas, Appwrite Storage, Socket.IO, and the GitHub REST API — giving everyone a single source of truth without clutter or fake metrics.
              </p>
            </div>
            <div className="lp-why-list lp-reveal">
              {[
                'Centralized project management with separate Admin & Member workspaces',
                'Shared Team Projects alongside personal My Projects views',
                'Live GitHub repository commits, pull requests, and branch tracking',
                'Automatic Saturday–Friday weekly project reporting',
                'Private, authenticated deliverable uploads via Appwrite Storage',
              ].map((item) => (
                <div key={item} className="lp-why-item">
                  <CheckCircle2 size={17} color="#C8795B" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-cta-banner lp-reveal">
          <div className="lp-container" style={{ textAlign: 'center' }}>
            <h2>Ready to Manage Your Projects Better?</h2>
            <p>Start organizing your repositories, tasks, and weekly updates today.</p>
            <div className="lp-hero-ctas" style={{ justifyContent: 'center' }}>
              <button type="button" className="primary-button lp-cta" onClick={onRegister}>
                Get Started <ArrowRight size={16} />
              </button>
              <button type="button" className="secondary-button lp-cta" onClick={onLogin}>
                Sign In
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="brand" style={{ padding: 0 }}>
            <div className="brand-mark">
              <Activity size={18} strokeWidth={2.5} />
            </div>
            <span>
              repo<span className="brand-blue">pulse</span>
            </span>
          </div>
          <div className="lp-footer-links">
            <a href="#home">Home</a>
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <button type="button" onClick={onLogin}>Sign In</button>
            <button type="button" onClick={onRegister}>Create Account</button>
          </div>
          <div className="lp-copy">© {new Date().getFullYear()} RepoPulse</div>
        </div>
      </footer>

      {scrolled && (
        <button
          type="button"
          className="lp-back-top"
          aria-label="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <ArrowUp size={18} />
        </button>
      )}
    </div>
  );
}
