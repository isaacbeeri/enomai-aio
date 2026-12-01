import React, { useState, useEffect, createContext, useContext, useRef, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { 
  Compass, 
  BrainCircuit, 
  Layers, 
  History, 
  KeyRound, 
  LayoutDashboard, 
  LogOut, 
  Settings, 
  ChevronRight,
  User,
  Shield,
  Loader2,
  Sun,
  Moon,
  HelpCircle,
  Coins,
  Menu,
  X,
  Sparkles,
  Clock
} from 'lucide-react';
import Home from './pages/Home';
import GenerateQA from './pages/GenerateQA';
import GEOJourney from './pages/GEOJourney';
import CompetitiveMonitoring from './pages/CompetitiveMonitoring';
import HistoryPage from './pages/History';
import APIKeysPage from './pages/API';
import LandingPage from './pages/Landing';
import HelpPage from './pages/Help';
import PricingPage from './pages/Pricing';
import AdminPage from './pages/Admin';
import StateOfGEO2024 from './pages/StateOfGEO2024';
import TermsAgreementModal from './components/TermsAgreementModal';
import MandatoryMfaEnrollmentModal from './components/MandatoryMfaEnrollmentModal';
import TermsAndConditions from './pages/TermsAndConditions';
import PrivacyPolicy from './pages/PrivacyPolicy';
import AboutUs from './pages/AboutUs';
import ContactUs from './pages/ContactUs';
import Blog from './pages/Blog';
import BlogPost from './pages/BlogPost';
import Footer from './components/Footer';
import CompanyLogo from './components/CompanyLogo';
import { getFormattedBuildTimestamp, getFormattedLocalDate } from './utils/buildInfo';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const ThemeContext = createContext(null);
export const useTheme = () => useContext(ThemeContext);

const BrandThemeContext = createContext(null);
const isAdminUser = (u) => {
  if (!u) return false;
  const e = String(u.email || u?.user?.email || '').toLowerCase().trim();
  if (e === 'isaac.beeri@gmail.com') return true;
  return u.is_admin === 1 || u.is_admin === '1' || u.is_admin === true || u?.user?.is_admin === 1;
};
export const useBrandTheme = () => useContext(BrandThemeContext);

const DebugContext = createContext(null);
export const useDebug = () => useContext(DebugContext);

function hexToHsl(hex, isDark = false) {
  let r = 0, g = 0, b = 0;
  const cleanHex = String(hex || '#7c3aed').trim();
  
  if (cleanHex.length === 4) {
    r = parseInt(cleanHex[1] + cleanHex[1], 16);
    g = parseInt(cleanHex[2] + cleanHex[2], 16);
    b = parseInt(cleanHex[3] + cleanHex[3], 16);
  } else if (cleanHex.length === 7) {
    r = parseInt(cleanHex.substring(1, 3), 16);
    g = parseInt(cleanHex.substring(3, 5), 16);
    b = parseInt(cleanHex.substring(5, 7), 16);
  }
  
  r /= 255;
  g /= 255;
  b /= 255;
  
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  // Ensure high contrast in dark mode (prevent dark navy or dark purple from blending into background)
  if (isDark) {
    l = Math.max(0.68, Math.min(0.82, l < 0.5 ? l + 0.35 : l));
    s = Math.min(0.9, Math.max(0.45, s));
  } else {
    l = Math.max(0.35, Math.min(0.55, l));
  }
  
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function AuthenticatedLayout({ children }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      updateBrandTheme('', '', '#7c3aed');
      prevPathRef.current = location.pathname;
    }
  }, [location.pathname, updateBrandTheme]);

  const currentPath = location.pathname;

  const menuItems = [
    { name: 'Home', path: '/', icon: LayoutDashboard },
    { name: 'Q&A Workspace', path: '/qa', icon: BrainCircuit },
    { name: 'GEO Journey', path: '/journey', icon: Compass },
    { name: 'Audit History', path: '/history', icon: History },
    { name: 'Research Report', path: '/research/state-of-geo-2024', icon: Sparkles },
    { name: 'Help & Docs', path: '/help', icon: HelpCircle },
    { name: 'Pricing & Credits', path: '/pricing', icon: Coins }
  ];

  if (isAdminUser(user)) {
    menuItems.push({ name: 'Admin Portal', path: '/admin', icon: Shield });
  }

  return (
    <div className="flex min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] text-[#141026] dark:text-slate-100 overflow-hidden font-sans transition-colors duration-300">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-[#141026]/45 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside role="complementary" aria-label="Sidebar Navigation" className={`fixed inset-y-0 left-0 w-64 bg-white dark:bg-[#130F24] border-r border-[#EFEAF8] dark:border-white/10 flex flex-col z-40 lg:relative lg:translate-x-0 transition-transform duration-300 ease-in-out ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="h-16 flex items-center justify-between px-6 border-b border-[#EFEAF8] dark:border-white/10 w-full">
          <Link 
            to="/" 
            onClick={() => {
              updateBrandTheme('', '', '#7c3aed');
              setSidebarOpen(false);
            }}
            className="flex items-center gap-3 hover:opacity-90 transition-opacity min-w-0"
          >
            {activeBrand.logo_url ? (
              <CompanyLogo 
                domain={activeBrand.name} 
                logoUrl={activeBrand.logo_url} 
                companyName={activeBrand.name} 
                className="w-8 h-8 rounded-lg object-contain" 
              />
            ) : (
              <img 
                src="/logo.png" 
                alt="Enomai AIO - Generative Engine Optimization (GEO) & AI Search Visibility Platform" 
                width="32"
                height="32"
                loading="eager"
                decoding="async"
                className="w-8 h-8 rounded-lg object-contain shrink-0"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            )}
            <div className="flex flex-col min-w-0">
              {activeBrand.name ? (
                <>
                  <span className="font-extrabold text-sm leading-tight tracking-tight text-[#141026] dark:text-white truncate block" title={activeBrand.name}>
                    {activeBrand.name}
                  </span>
                  <span className="text-[10px] text-[#7C3AED] dark:text-purple-400 font-semibold tracking-wider uppercase mt-0.5">
                    Active Audit
                  </span>
                </>
              ) : (
                <span className="font-extrabold text-base leading-tight tracking-tight text-[#141026] dark:text-white truncate block">
                  Enomai<span className="text-[#8B5CF6]">AIO</span>
                </span>
              )}
            </div>
          </Link>

          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg border border-[#EAE2F8] dark:border-white/10 text-[#6E6585] hover:text-[#141026] dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-4 border-b border-[#EFEAF8] dark:border-white/10 bg-[#FAF8FF]/70 dark:bg-black/15">
          <div className="bg-white dark:bg-[#1A1430] border border-[#EAE2F8] dark:border-white/10 shadow-sm rounded-xl p-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#F4ECFD] dark:bg-purple-900/40 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-[#7C3AED] dark:text-purple-300" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs text-[#524C66] dark:text-slate-300 truncate">{user?.email}</span>
              <span className="text-[11px] font-bold text-[#7C3AED] dark:text-emerald-400">
                {isAdminUser(user) ? 'System Admin (Unlimited)' : user?.is_premium ? 'Premium Mode' : (user?.tokens_remaining != null ? `${user.tokens_remaining} tokens left` : 'Loading credits...')}
              </span>
            </div>
          </div>
        </div>

        <nav role="navigation" aria-label="Main Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPath === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => {
                  if (item.path === '/' || item.path === '/qa') {
                    updateBrandTheme('', '', '#7c3aed');
                  }
                  setSidebarOpen(false);
                }}
                className={`flex items-center px-4 py-2.5 rounded-xl transition-all duration-200 group ${
                  isActive 
                    ? 'bg-gradient-to-r from-[#7C3AED] to-[#9D4EDD] text-white shadow-md shadow-[#7C3AED]/20' 
                    : 'text-[#524C66] dark:text-slate-400 hover:text-[#7C3AED] dark:hover:text-slate-100 hover:bg-[#FAF8FF] dark:hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 mr-3 transition-transform duration-200 ${isActive ? '' : 'group-hover:scale-110'}`} />
                <span className="text-sm font-semibold">{item.name}</span>
                {isActive && <ChevronRight className="w-4 h-4 ml-auto text-white" />}
              </Link>
            );
          })}
        </nav>

        {/* Dynamic Theme Selector Toolbar */}
        <div className="px-4 py-2.5 border-t border-[#EFEAF8] dark:border-white/10 flex items-center justify-between bg-[#FAF8FF]/70 dark:bg-black/15">
          <span className="text-[10px] font-bold text-[#6E6585] dark:text-slate-400 uppercase tracking-widest">
            Appearance
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => setTheme('light')}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                theme === 'light' 
                  ? 'bg-white dark:bg-slate-900 text-[#7C3AED] border-[#E4DBF5] dark:border-white/15 shadow-sm' 
                  : 'text-[#8B7FA8] border-transparent hover:text-[#141026] dark:hover:text-slate-200'
              }`}
              title="Light Theme"
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                theme === 'dark' 
                  ? 'bg-white dark:bg-slate-900 text-indigo-500 border-[#E4DBF5] dark:border-white/15 shadow-sm' 
                  : 'text-[#8B7FA8] border-transparent hover:text-[#141026] dark:hover:text-slate-200'
              }`}
              title="Dark Theme"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setTheme('system')}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                theme === 'system' 
                  ? 'bg-white dark:bg-slate-900 text-[#B55FA8] border-[#E4DBF5] dark:border-white/15 shadow-sm' 
                  : 'text-[#8B7FA8] border-transparent hover:text-[#141026] dark:hover:text-slate-200'
              }`}
              title="System Theme"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-[#EFEAF8] dark:border-white/10 bg-[#FAF8FF]/40 dark:bg-black/15">
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="flex items-center w-full px-4 py-2.5 rounded-xl text-[#524C66] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all duration-200 cursor-pointer"
          >
            <LogOut className="w-4 h-4 mr-3" />
            <span className="text-sm font-semibold">Sign Out</span>
          </button>
        </div>
      </aside>

      <main id="main-content" role="main" className="flex-1 flex flex-col relative overflow-y-auto min-w-0">
        {/* Mobile Header Bar */}
        <header role="banner" className="h-16 border-b border-[#EFEAF8] dark:border-white/10 bg-white/90 dark:bg-[#130F24]/90 backdrop-blur-xl flex items-center justify-between px-6 z-20 lg:hidden shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 -ml-2 rounded-xl text-[#524C66] dark:text-slate-300 hover:bg-[#FAF8FF] dark:hover:bg-white/5"
            >
              <Menu className="w-6 h-6" />
            </button>
            <span className="font-extrabold text-sm tracking-tight text-[#141026] dark:text-white">
              {activeBrand.name || 'Enomai AIO'}
            </span>
          </div>

          <img 
            src="/logo.png" 
            alt="Enomai AIO - Generative Engine Optimization Platform Logo" 
            width="32"
            height="32"
            loading="eager"
            decoding="async"
            className="w-8 h-8 rounded-lg object-contain shrink-0" 
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        </header>

        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#7C3AED]/5 rounded-full blur-[120px] pointer-events-none z-0" />
        <div className="p-3 sm:p-6 md:p-8 relative z-10 flex-1 flex flex-col min-w-0">
          {children}
        </div>
      </main>
    </div>
  );
}

function UnauthenticatedLayout({ children }) {
  const { theme, setTheme } = useTheme();
  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] text-[#141026] dark:text-slate-100 flex flex-col font-sans transition-colors duration-300">
      <header role="banner" className="h-16 bg-white/90 dark:bg-[#130F24]/90 border-b border-[#EFEAF8] dark:border-white/10 backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 z-20 sticky top-0">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Enomai AIO Home">
            <img 
              src="/logo.png" 
              alt="Enomai AIO - Generative Engine Optimization Platform Logo" 
              width="32"
              height="32"
              loading="eager"
              decoding="async"
              className="w-8 h-8 rounded-lg object-contain shrink-0" 
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <span className="font-extrabold text-base tracking-tight text-[#141026] dark:text-white">
              Enomai<span className="text-[#8B5CF6]">AIO</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#524C66] dark:text-slate-300">
            <Link to="/" className="hover:text-[#7C3AED] transition-colors">Home</Link>
            <Link to="/help" className="hover:text-[#7C3AED] transition-colors">Docs</Link>
            <Link to="/research/state-of-geo-2024" className="hover:text-[#7C3AED] transition-colors">Research</Link>
            <Link to="/blog" className="hover:text-[#7C3AED] transition-colors">Blog</Link>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl border border-[#EAE2F8] dark:border-white/10 text-[#6E6585] hover:text-[#141026] dark:text-slate-400 dark:hover:text-white bg-white dark:bg-transparent transition-colors cursor-pointer"
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            
            <Link
              to="/?mode=login"
              className="px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs rounded-xl transition-all shadow-sm shadow-[#7C3AED]/20"
            >
              Sign In / Register
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" role="main" tabIndex={-1} className="flex-1 max-w-5xl w-full mx-auto py-10 px-4 sm:px-6">
        {children}
      </main>
      <Footer />
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Light-first default appearance with persistent Light / Dark / System switcher
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('enomai_theme_v2') || 'light';
  });

  const [activeBrand, setActiveBrand] = useState({
    name: '',
    logo_url: '',
    primary_color: '#7c3aed'
  });

  useEffect(() => {
    const legacyToken = localStorage.getItem('geo_token');
    const headers = legacyToken ? { 'Authorization': `Bearer ${legacyToken}` } : {};
    fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers,
    })
      .then(res => {
        if (res.ok) return res.json();
        throw new Error('Session expired');
      })
      .then(data => {
        if (data && data.user) {
          setUser(data.user);
          localStorage.setItem('geo_user', JSON.stringify(data.user));
        }
      })
      .catch(() => {
        localStorage.removeItem('geo_token');
        localStorage.removeItem('geo_user');
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  // Theme Sync effect
  useEffect(() => {
    const root = window.document.documentElement;
    const applyTheme = (t) => {
      root.classList.remove('light', 'dark');
      if (t === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        root.classList.add(systemTheme);
      } else {
        root.classList.add(t);
      }
    };
    
    applyTheme(theme);
    localStorage.setItem('enomai_theme_v2', theme);

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemChange = (e) => {
        root.classList.remove('light', 'dark');
        root.classList.add(e.matches ? 'dark' : 'light');
      };
      mediaQuery.addEventListener('change', handleSystemChange);
      return () => mediaQuery.removeEventListener('change', handleSystemChange);
    }
  }, [theme]);

  // Brand mimicking HSL override with dark mode contrast adaptation
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark') || theme === 'dark';
    const hslString = hexToHsl(activeBrand.primary_color, isDark);
    document.documentElement.style.setProperty('--primary', hslString);
    document.documentElement.style.setProperty('--ring', hslString);
  }, [activeBrand.primary_color, theme]);

  const login = (arg1, arg2) => {
    let token = typeof arg1 === 'string' ? arg1 : (typeof arg2 === 'string' ? arg2 : null);
    let userData = typeof arg1 === 'object' && arg1 !== null ? arg1 : (typeof arg2 === 'object' && arg2 !== null ? arg2 : null);

    // Session JWT is stored in an HttpOnly cookie by the server; remove any legacy localStorage token
    localStorage.removeItem('geo_token');
    if (userData) {
      if (String(userData.email || '').toLowerCase().trim() === 'isaac.beeri@gmail.com') {
        userData.is_admin = 1;
        userData.is_premium = 1;
        userData.tokens_remaining = 999999;
      }
      userData.has_agreed_tc = 1;
      localStorage.setItem('geo_user', JSON.stringify(userData));
      setUser(userData);
    }
  };

  const logout = () => {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    localStorage.removeItem('geo_token');
    localStorage.removeItem('geo_user');
    setUser(null);
    setActiveBrand({
      name: '',
      logo_url: '',
      primary_color: '#7c3aed'
    });
  };

  const updateBrandTheme = (name, logoUrl, color) => {
    setActiveBrand({
      name: name || '',
      logo_url: logoUrl || '',
      primary_color: color || '#7c3aed'
    });
  };

  const [debugLogs, setDebugLogs] = useState([]);
  const [debugOpen, setDebugOpen] = useState(false);
  const [serverVersion, setServerVersion] = useState(null);

  useEffect(() => {
    fetch('/api/system/version')
      .then(res => res.json())
      .then(data => setServerVersion(data))
      .catch(() => {});
  }, []);

  const addDebugLog = useCallback((msg, type = 'info', data = null) => {
    const timestamp = new Date().toLocaleTimeString();
    const logItem = { id: Date.now() + Math.random(), timestamp, msg, type, data };
    setDebugLogs(prev => [logItem, ...prev].slice(0, 50));
  }, []);

  // Log Auth State Changes safely without re-render loop
  useEffect(() => {
    const isAdmin = isAdminUser(user);
    const msg = `Auth state update: user=${user?.email || 'Guest'}, isAdmin=${isAdmin}, session=${user ? 'HttpOnly Cookie' : 'None'}`;
    const timestamp = new Date().toLocaleTimeString();
    const logItem = { id: Date.now() + Math.random(), timestamp, msg, type: isAdmin ? 'success' : 'info' };
    setDebugLogs(prev => [logItem, ...prev].slice(0, 50));
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] flex flex-col items-center justify-center text-[#524C66] dark:text-slate-400 gap-4">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
        <span className="text-sm font-semibold tracking-wider uppercase">Loading Session...</span>
      </div>
    );
  }

  if (user && user.mfa_enrollment_required) {
    return (
      <ThemeContext.Provider value={{ theme, setTheme }}>
        <MandatoryMfaEnrollmentModal
          user={user}
          onComplete={(data) => {
            localStorage.removeItem('geo_token');
            const updated = { ...(data.user || user), mfa_enabled: 1, mfa_enrollment_required: false };
            localStorage.setItem('geo_user', JSON.stringify(updated));
            setUser(updated);
          }}
          onLogout={logout}
        />
      </ThemeContext.Provider>
    );
  }

  if (user && user.has_agreed_tc === 0) {
    return (
      <ThemeContext.Provider value={{ theme, setTheme }}>
        <TermsAgreementModal 
          user={user} 
          onAgree={() => {
            const updated = { ...user, has_agreed_tc: 1 };
            localStorage.setItem('geo_user', JSON.stringify(updated));
            setUser(updated);
          }} 
          onLogout={logout} 
        />
      </ThemeContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, setUser }}>
      <ThemeContext.Provider value={{ theme, setTheme }}>
        <BrandThemeContext.Provider value={{ activeBrand, updateBrandTheme }}>
          <DebugContext.Provider value={{ debugLogs, addDebugLog, debugOpen, setDebugOpen }}>
            <Router>
              <Routes>
                {!user ? (
                  <>
                    <Route path="/help" element={<UnauthenticatedLayout><HelpPage /></UnauthenticatedLayout>} />
                    <Route path="/research/state-of-geo-2024" element={<UnauthenticatedLayout><StateOfGEO2024 /></UnauthenticatedLayout>} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsAndConditions />} />
                    <Route path="/about" element={<AboutUs />} />
                    <Route path="/contact" element={<ContactUs />} />
                    <Route path="/blog" element={<Blog />} />
                    <Route path="/blog/:slug" element={<BlogPost />} />
                    <Route path="*" element={<LandingPage />} />
                  </>
                ) : (
                  <>
                    <Route path="/" element={<AuthenticatedLayout><Home /></AuthenticatedLayout>} />
                    <Route path="/journey" element={<AuthenticatedLayout><GEOJourney /></AuthenticatedLayout>} />
                    <Route path="/competitive" element={<AuthenticatedLayout><CompetitiveMonitoring /></AuthenticatedLayout>} />
                    <Route path="/qa" element={<AuthenticatedLayout><GenerateQA /></AuthenticatedLayout>} />
                    <Route path="/history" element={<AuthenticatedLayout><HistoryPage /></AuthenticatedLayout>} />
                    <Route path="/help" element={<AuthenticatedLayout><HelpPage /></AuthenticatedLayout>} />
                    <Route path="/pricing" element={<AuthenticatedLayout><PricingPage /></AuthenticatedLayout>} />
                    <Route path="/research/state-of-geo-2024" element={<AuthenticatedLayout><StateOfGEO2024 /></AuthenticatedLayout>} />
                    <Route path="/privacy" element={<PrivacyPolicy />} />
                    <Route path="/terms" element={<TermsAndConditions />} />
                    <Route path="/about" element={<AboutUs />} />
                    <Route path="/contact" element={<ContactUs />} />
                    <Route path="/blog" element={<Blog />} />
                    <Route path="/blog/:slug" element={<BlogPost />} />
                    <Route path="/admin" element={isAdminUser(user) ? <AuthenticatedLayout><AdminPage /></AuthenticatedLayout> : <AuthenticatedLayout><GEOJourney /></AuthenticatedLayout>} />
                    <Route path="*" element={<AuthenticatedLayout><Home /></AuthenticatedLayout>} />
                  </>
                )}
              </Routes>
            </Router>

            {/* Live Debug Cockpit Floating Widget (Admins Only) */}
            {isAdminUser(user) && (
              <div className="fixed bottom-4 right-4 z-50 font-mono text-xs shadow-2xl">
              {!debugOpen ? (
                <button 
                  onClick={() => setDebugOpen(true)}
                  className="bg-slate-900 text-emerald-400 border border-emerald-500/50 px-3.5 py-2 rounded-xl flex items-center gap-2 hover:bg-slate-800 transition-all font-semibold"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  🐛 Live Debug Window ({debugLogs.length})
                </button>
              ) : (
                <div className="bg-slate-950 text-slate-100 border border-slate-700/80 rounded-2xl w-96 max-w-[calc(100vw-2rem)] overflow-hidden shadow-2xl">
                  <div className="bg-slate-900 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-emerald-400 text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE SYSTEM DEBUGGER
                    </div>
                    <button 
                      onClick={() => setDebugOpen(false)}
                      className="text-slate-400 hover:text-white text-xs px-2 py-0.5 rounded hover:bg-slate-800"
                    >
                      ✕ Close
                    </button>
                  </div>

                  <div className="p-3 bg-slate-900/60 border-b border-slate-800 space-y-2 text-[11px]">
                    {/* Current Running Build Date & Time Stamp */}
                    <div className="bg-slate-950/90 border border-emerald-500/40 rounded-xl p-2.5 space-y-1 shadow-inner">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-semibold text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          Running Build
                        </span>
                        <span className="text-[9px] text-emerald-400 font-bold bg-emerald-950/80 border border-emerald-500/40 px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Active Revision
                        </span>
                      </div>
                      <div className="text-emerald-400 font-bold font-mono text-[11px] flex items-center gap-1.5 pt-0.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{getFormattedBuildTimestamp()}</span>
                      </div>
                      <div className="text-slate-400 text-[10px] flex items-center justify-between pt-1 border-t border-slate-800/80 mt-1">
                        <span className="text-slate-500">Local Browser Time:</span>
                        <span className="text-slate-300 font-medium">{getFormattedLocalDate()}</span>
                      </div>
                      {serverVersion?.server_boot_time && (
                        <div className="text-slate-400 text-[9px] flex items-center justify-between pt-0.5">
                          <span className="text-slate-500">Backend Boot:</span>
                          <span className="text-cyan-400 font-mono font-medium">{getFormattedBuildTimestamp(serverVersion.server_boot_time)}</span>
                        </div>
                      )}
                    </div>

                    <div><span className="text-slate-500">User Email:</span> <span className="text-amber-300 font-bold">{user?.email || 'Not logged in'}</span></div>
                    <div><span className="text-slate-500">Admin Role:</span> <span className={isAdminUser(user) ? 'text-emerald-400 font-bold' : 'text-slate-400'}>{isAdminUser(user) ? 'YES (Super Admin)' : 'NO (Standard User)'}</span></div>
                    <div><span className="text-slate-500">Tokens Remaining:</span> <span className="text-cyan-300 font-bold">{user?.tokens_remaining ?? 'N/A'}</span></div>
                    <div><span className="text-slate-500">Session Auth:</span> <span className={user ? 'text-emerald-400' : 'text-rose-400'}>{user ? 'HttpOnly Cookie (Active)' : 'Signed Out'}</span></div>
                  </div>

                  <div className="p-3 max-h-56 overflow-y-auto space-y-2 text-[10px] bg-slate-950">
                    {debugLogs.length === 0 ? (
                      <div className="text-slate-500 italic py-2 text-center">No debug logs yet. Perform actions on screen to track steps live.</div>
                    ) : (
                      debugLogs.map(log => (
                        <div key={log.id} className="border-b border-slate-900 pb-1.5 leading-relaxed">
                          <div className="flex items-center gap-2 text-slate-500 text-[9px]">
                            <span>[{log.timestamp}]</span>
                            <span className={log.type === 'error' ? 'text-rose-400 font-bold' : log.type === 'success' ? 'text-emerald-400 font-bold' : 'text-cyan-400'}>
                              {log.type.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-slate-200 mt-0.5 break-words">{log.msg}</div>
                          {log.data && (
                            <pre className="text-[9px] text-slate-400 bg-slate-900 p-1 rounded mt-1 overflow-x-auto">
                              {JSON.stringify(log.data, null, 2)}
                            </pre>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            )}
          </DebugContext.Provider>
        </BrandThemeContext.Provider>
      </ThemeContext.Provider>
    </AuthContext.Provider>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('Uncaught React Error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-lg shadow-2xl space-y-4">
            <h1 className="text-xl font-bold text-rose-400">Application Recovered from Error</h1>
            <p className="text-sm text-slate-300">A runtime error occurred in the browser component:</p>
            <pre className="bg-slate-950 text-rose-300 text-xs p-3 rounded-xl overflow-x-auto text-left border border-slate-800">
              {this.state.error?.toString() || 'Unknown React error'}
            </pre>
            <button 
              onClick={() => {
                localStorage.removeItem('geo_token');
                localStorage.removeItem('geo_user');
                window.location.href = '/';
              }}
              className="px-6 py-2.5 bg-primary text-white text-sm font-semibold rounded-xl hover:opacity-90 transition-opacity"
            >
              Reset Session & Return to Homepage
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AppWithBoundary() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
