import { BarChart3, Dumbbell, LayoutDashboard, LogOut, Mic, User as UserIcon } from 'lucide-react';
import { useCallback, useState } from 'react';
import AuthPage from './components/AuthPage';
import DashboardView from './components/DashboardView';
import ExercisesView from './components/ExercisesView';
import LandingPage from './components/LandingPage';
import ProfileView from './components/ProfileView';
import ProgressView from './components/ProgressView';
import ResultsView from './components/ResultsView';
import StudioAnalyzer from './components/StudioAnalyzer';
import { fetchAnalysisDetail, fetchDashboard, logoutAccount } from './lib/api';
import { ProgressSummary, User, VocalAnalysis } from './types';

type RouteView = 'landing' | 'auth' | 'dashboard' | 'analyze' | 'results' | 'exercises' | 'progress' | 'profile';

const EMPTY_SUMMARY: ProgressSummary = {
  totalAnalyses: 0,
  totalPracticeSessions: 0,
  totalPracticeSeconds: 0,
  bestScore: 0,
  latestScore: 0,
  averageScore: 0,
  improvementDelta: 0,
  completedExerciseIds: [],
  history: [],
  recentPractice: [],
};

export default function App() {
  const [view, setView] = useState<RouteView>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<ProgressSummary>(EMPTY_SUMMARY);
  const [activeAnalysis, setActiveAnalysis] = useState<VocalAnalysis | null>(null);
  const [analyzeInitialMode, setAnalyzeInitialMode] = useState<'record' | 'upload'>('record');
  const [highlightedExercise, setHighlightedExercise] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await fetchDashboard();
      setUser(data.user);
      setSummary(data.summary);
    } catch {
      // Ignore if logged out
    }
  }, []);

  const handleAuthSuccess = async (authedUser: User) => {
    setUser(authedUser);
    await refreshDashboard();
    setView('dashboard');
  };

  const handleLogout = async () => {
    await logoutAccount();
    setUser(null);
    setSummary(EMPTY_SUMMARY);
    setActiveAnalysis(null);
    setView('landing');
  };

  const handleOpenAnalysis = async (id: number) => {
    setLoadingDetail(true);
    try {
      const res = await fetchAnalysisDetail(id);
      setActiveAnalysis(res.analysis);
      setView('results');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAnalysisComplete = async (analysis: VocalAnalysis) => {
    setActiveAnalysis(analysis);
    setView('results');
    await refreshDashboard();
  };

  if (!user) {
    if (view === 'auth') {
      return (
        <AuthPage
          initialMode={authMode}
          onSuccess={handleAuthSuccess}
          onBack={() => setView('landing')}
        />
      );
    }
    return (
      <LandingPage
        onNavigateAuth={(mode) => {
          setAuthMode(mode);
          setView('auth');
        }}
      />
    );
  }

  const navItems: Array<{ id: RouteView; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'analyze', label: 'Analyse Voice', icon: Mic },
    { id: 'exercises', label: 'Exercises', icon: Dumbbell },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const activeBreadcrumb =
    view === 'results'
      ? 'Studio / Analysis Report'
      : `Studio / ${navItems.find((n) => n.id === view)?.label || 'Dashboard'}`;

  return (
    <div className="min-h-screen bg-[#0B0B0B] text-white flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-white/10 bg-[#111111] shrink-0">
        <div className="px-6 py-5 border-b border-white/10">
          <span className="font-display text-lg font-bold tracking-tight text-white block">
            AI Singing Assistant
          </span>
          <span className="text-xs text-[#BDBDBD] mt-0.5 block">Personal Vocal Studio</span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id || (view === 'results' && item.id === 'analyze');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF2020] text-white studio-red-glow'
                    : 'text-[#BDBDBD] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2">
            <p className="text-sm font-medium text-white truncate">{user.name}</p>
            <p className="text-xs text-[#BDBDBD] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#BDBDBD] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#FF4D4D]" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0B0B0B]/95 backdrop-blur-md px-5 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold text-white whitespace-nowrap">
              AI Singing Assistant
            </span>
            <span className="hidden lg:inline text-xs font-medium text-[#BDBDBD] truncate">
              {activeBreadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAnalyzeInitialMode('record');
                setView('analyze');
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#FF2020] hover:bg-[#DC143C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              New Analysis
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#BDBDBD] hover:text-white bg-[#171717] border border-white/10 rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Exit
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <nav className="lg:hidden flex items-center gap-1 overflow-x-auto border-b border-white/10 bg-[#111111] px-4 py-2">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#FF2020] text-white' : 'text-[#BDBDBD]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <main className="flex-1 mx-auto w-full max-w-[1200px] px-5 sm:px-8 py-8">
          {loadingDetail ? (
            <div className="rounded-xl bg-[#171717] border border-white/10 p-10 text-center text-sm text-[#BDBDBD]">
              Loading vocal analysis report...
            </div>
          ) : view === 'dashboard' ? (
            <DashboardView
              user={user}
              summary={summary}
              onStartRecord={() => {
                setAnalyzeInitialMode('record');
                setView('analyze');
              }}
              onStartUpload={() => {
                setAnalyzeInitialMode('upload');
                setView('analyze');
              }}
              onSelectAnalysis={handleOpenAnalysis}
              onOpenExercises={() => setView('exercises')}
              onOpenProgress={() => setView('progress')}
            />
          ) : view === 'analyze' ? (
            <StudioAnalyzer
              initialMode={analyzeInitialMode}
              onAnalysisComplete={handleAnalysisComplete}
            />
          ) : view === 'results' && activeAnalysis ? (
            <ResultsView
              analysis={activeAnalysis}
              onAnalyzeAgain={() => setView('analyze')}
              onBackDashboard={() => setView('dashboard')}
              onOpenExercise={(exId) => {
                setHighlightedExercise(exId);
                setView('exercises');
              }}
            />
          ) : view === 'exercises' ? (
            <ExercisesView
              completedExerciseIds={summary.completedExerciseIds}
              highlightedExerciseId={highlightedExercise}
              onPracticeLogged={refreshDashboard}
            />
          ) : view === 'progress' ? (
            <ProgressView
              summary={summary}
              onSelectAnalysis={handleOpenAnalysis}
              onRefresh={refreshDashboard}
              onStartAnalyze={() => setView('analyze')}
            />
          ) : (
            <ProfileView user={user} onUserUpdated={(u) => setUser(u)} />
          )}
        </main>
      </div>
    </div>
  );
}
