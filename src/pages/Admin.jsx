import React, { useState, useEffect, useMemo } from 'react';
import { 
  Shield, 
  Users, 
  History, 
  Trash2, 
  Coins, 
  Search, 
  ToggleLeft, 
  ToggleRight, 
  CheckCircle2, 
  AlertCircle,
  Eye,
  X,
  UserCheck,
  Loader2
} from 'lucide-react';

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'logs'
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('all');
  const [selectedLog, setSelectedLog] = useState(null);
  const [loading, setLoading] = useState(false);

  // Pagination / Limits
  const [visibleLogsCount, setVisibleLogsCount] = useState(50);

  useEffect(() => {
    fetchUsers();
    fetchLogs();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setUsers(data);
      }
    } catch (err) {
      console.error('Failed to fetch users:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchLogs = async () => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/logs', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setLogs(data);
      }
    } catch (err) {
      console.error('Failed to fetch logs:', err.message);
    }
  };

  const handleUpdateUser = async (userId, newTokens, newPremium) => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userId,
          tokens_remaining: newTokens,
          is_premium: newPremium ? 1 : 0
        })
      });
      if (res.ok) {
        setUsers(users.map(u => u.id === userId ? { ...u, tokens_remaining: newTokens, is_premium: newPremium ? 1 : 0 } : u));
        fetchLogs(); // refresh audit logs
      }
    } catch (err) {
      console.error('Update failed:', err.message);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (!window.confirm('Are you absolutely sure you want to delete this user? All historical data, monitors, and Q&A keys will be permanently deleted.')) {
      return;
    }

    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ userId })
      });
      if (res.ok) {
        setUsers(users.filter(u => u.id !== userId));
        fetchLogs();
      }
    } catch (err) {
      console.error('Delete failed:', err.message);
    }
  };

  // Filtered lists
  const filteredUsers = useMemo(() => {
    return users.filter(u => u.email.toLowerCase().includes(userSearch.toLowerCase()));
  }, [users, userSearch]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const emailMatch = log.email.toLowerCase().includes(logSearch.toLowerCase());
      const actionMatch = logActionFilter === 'all' || log.action === logActionFilter;
      return emailMatch && actionMatch;
    });
  }, [logs, logSearch, logActionFilter]);

  // Unique actions for log filter dropdown
  const uniqueActions = useMemo(() => {
    return ['all', ...new Set(logs.map(l => l.action))];
  }, [logs]);

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/5 pb-6">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            <Shield className="w-8 h-8 text-primary" />
            Admin Portal
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            System administration cockpit. Manage user credentials, adjust credit levels, and audit activity history.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-white/5 shrink-0">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'users' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>User Accounts ({users.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'logs' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit Logs ({logs.length})</span>
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-6 animate-fade-in">
          {/* User management Controls */}
          <div className="relative">
            <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter users by email address..."
              className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors shadow-sm"
            />
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden border border-slate-200 dark:border-white/5 shadow-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-white/5 text-slate-550 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <th className="p-4">ID</th>
                  <th className="p-4">User Email</th>
                  <th className="p-4">Created Date</th>
                  <th className="p-4 text-center">Remaining Tokens</th>
                  <th className="p-4 text-center">Subscription Tier</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/5">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="p-12 text-center text-slate-500">
                      <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-2" />
                      <span>Loading accounts registry...</span>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="p-12 text-center text-slate-500 italic">
                      No accounts matched the search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-100/20 dark:hover:bg-white/5 transition-colors">
                      <td className="p-4 font-mono font-bold text-slate-400">{u.id}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-200">{u.email}</span>
                          {u.email === 'isaac.beeri@gmail.com' && (
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[9px] text-primary font-bold uppercase tracking-wide">
                              Super Admin
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-slate-500">{new Date(u.created_at).toLocaleDateString()}</td>
                      
                      {/* Tokens Remaining adjustment controls */}
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2.5">
                          <button
                            onClick={() => handleUpdateUser(u.id, Math.max(0, u.tokens_remaining - 5), u.is_premium)}
                            className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-700 font-bold transition-all text-xs flex items-center justify-center shadow-sm"
                            title="Deduct 5 tokens"
                          >
                            -5
                          </button>
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-white min-w-[24px] text-center">
                            {u.tokens_remaining}
                          </span>
                          <button
                            onClick={() => handleUpdateUser(u.id, u.tokens_remaining + 5, u.is_premium)}
                            className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-700 font-bold transition-all text-xs flex items-center justify-center shadow-sm"
                            title="Add 5 tokens"
                          >
                            +5
                          </button>
                        </div>
                      </td>

                      {/* Premium Role Toggler */}
                      <td className="p-4">
                        <div className="flex items-center justify-center">
                          <button
                            onClick={() => handleUpdateUser(u.id, u.tokens_remaining, !u.is_premium)}
                            className={`flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-all border ${
                              u.is_premium 
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20' 
                                : 'bg-slate-100 border-slate-250 text-slate-600 dark:bg-slate-800 dark:border-white/5 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {u.is_premium ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Premium</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="w-3.5 h-3.5 text-slate-400" />
                                <span>Standard</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleDeleteUser(u.id)}
                          disabled={u.email === 'isaac.beeri@gmail.com'}
                          className={`p-2 rounded-lg border border-slate-200 dark:border-white/5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/5 dark:hover:bg-red-500/10 transition-all ${
                            u.email === 'isaac.beeri@gmail.com' ? 'opacity-30 cursor-not-allowed' : ''
                          }`}
                          title="Delete user account"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-fade-in">
          {/* Audit log filters */}
          <div className="grid md:grid-cols-12 gap-4">
            <div className="relative md:col-span-8">
              <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search audit logs by email address..."
                className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors shadow-sm"
              />
            </div>
            
            <div className="md:col-span-4 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary transition-colors flex items-center justify-between shadow-sm">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider shrink-0 mr-2">Action:</span>
              <select
                value={logActionFilter}
                onChange={(e) => setLogActionFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer w-full text-right"
              >
                {uniqueActions.map(act => (
                  <option key={act} value={act} className="bg-white dark:bg-slate-900">{act === 'all' ? 'All Actions' : act}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Audit Log Table */}
          <div className="glass-panel rounded-2xl overflow-hidden border border-slate-200 dark:border-white/5 shadow-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-white/5 text-slate-550 dark:text-slate-400 font-bold uppercase tracking-wider">
                  <th className="p-4">Time</th>
                  <th className="p-4">User</th>
                  <th className="p-4">Action</th>
                  <th className="p-4">Details Summary</th>
                  <th className="p-4 text-right">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 font-mono text-[11px]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="p-12 text-center text-slate-500 italic font-sans text-xs">
                      No logs matched the filters.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.slice(0, visibleLogsCount).map((log) => {
                    // Extract quick string summary of details
                    let summary = '';
                    try {
                      if (log.action === 'GEO_AUDIT') {
                        summary = `Website: ${log.details.website_url} (Score: ${log.details.geo_overall_score})`;
                      } else if (log.action === 'QA_GENERATE') {
                        summary = `Website: ${log.details.website_url} (Count: ${log.details.count})`;
                      } else if (log.action === 'BILLING_CHECKOUT') {
                        summary = `Purchased: ${log.details.pkg} ($${log.details.amount})`;
                      } else if (log.action === 'ADMIN_USER_UPDATE') {
                        summary = `User #${log.details.target_user_id} Upd: tks=${log.details.new_tokens}, prem=${log.details.new_premium}`;
                      } else if (log.action === 'LOGIN') {
                        summary = `Login via: ${log.details.method || 'local'}`;
                      } else {
                        summary = JSON.stringify(log.details);
                      }
                    } catch (e) {
                      summary = log.details;
                    }

                    return (
                      <tr key={log.id} className="hover:bg-slate-100/20 dark:hover:bg-white/5 transition-colors">
                        <td className="p-4 text-slate-500 font-sans">{new Date(log.timestamp).toLocaleString()}</td>
                        <td className="p-4 font-sans font-bold text-slate-700 dark:text-slate-300">{log.email}</td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-850 border border-slate-300 dark:border-white/5 text-[9px] font-bold text-slate-655 dark:text-slate-300 uppercase tracking-wide">
                            {log.action}
                          </span>
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-400 font-sans truncate max-w-xs" title={summary}>
                          {summary}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => setSelectedLog(log)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/5 text-slate-550 dark:text-slate-400 hover:text-primary dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Inspect log JSON payload"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Show More Logs pagination helper */}
          {filteredLogs.length > visibleLogsCount && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setVisibleLogsCount(prev => prev + 50)}
                className="px-4 py-2 text-xs font-bold text-primary hover:text-primary/80 bg-primary/5 dark:bg-primary/10 border border-primary/25 rounded-xl hover:bg-primary/10 transition-colors"
              >
                Load More Logs (+50)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Log Payload Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-lg p-6 relative shadow-2xl animate-scale-up text-left flex flex-col max-h-[80vh]">
            <button 
              onClick={() => setSelectedLog(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-650 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 mb-4">
              <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Audit Log Inspector</span>
              <h4 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary shrink-0" />
                <span>Log ID #{selectedLog.id}</span>
              </h4>
            </div>

            <div className="space-y-3.5 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5">
                  <span className="font-bold text-slate-400 block mb-1">Triggered By</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedLog.email}</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5">
                  <span className="font-bold text-slate-400 block mb-1">Timestamp</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{new Date(selectedLog.timestamp).toLocaleString()}</span>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5">
                <span className="text-xs font-bold text-slate-400 block mb-1">Action Type</span>
                <span className="px-2 py-0.5 rounded bg-primary/10 border border-primary/20 text-[9px] font-mono font-bold text-primary uppercase tracking-wide">
                  {selectedLog.action}
                </span>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Log Details Payload (JSON)</span>
                <pre className="bg-slate-950 p-4 rounded-xl border border-white/5 text-[11px] text-slate-300 font-mono overflow-auto max-h-60 leading-relaxed select-all">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
