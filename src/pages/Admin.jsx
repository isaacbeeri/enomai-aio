import React, { useState, useEffect, useMemo } from 'react';
import { 
  Shield, 
  Users, 
  History, 
  Trash2, 
  Coins, 
  Search, 
  CheckCircle2, 
  AlertCircle,
  Eye,
  X,
  Loader2,
  Sparkles,
  Star,
  RefreshCw,
  FileText,
  Check,
  ArrowUpDown,
  UserPlus,
  Mail,
  Share2,
  Plug,
  Globe,
  ExternalLink,
  ThumbsUp,
  MessageSquare,
  Send,
  Ban,
  Clock,
  Edit3,
  LogOut
} from 'lucide-react';

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'logs' | 'research'
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState({
    total_users: 0,
    pending_users: 0,
    blocked_users: 0,
    premium_users: 0,
    total_tokens: 0,
    total_qas: 0,
    active_report_title: 'None',
    active_report_date: null
  });

  const [userSearch, setUserSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'blocked'
  const [approvalMsg, setApprovalMsg] = useState('');
  const [blockedDomains, setBlockedDomains] = useState([]);
  const [blockingUser, setBlockingUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [blockingSubmitting, setBlockingSubmitting] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('all');
  const [selectedLog, setSelectedLog] = useState(null);
  
  const [loading, setLoading] = useState(false);
  const [agentRunning, setAgentRunning] = useState(false);
  const [agentSuccessMsg, setAgentSuccessMsg] = useState('');
  
  // Sorting & Invitation States
  const [userSortField, setUserSortField] = useState('id');
  const [userSortOrder, setUserSortOrder] = useState('asc');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);

  // Password & 2FA Reset States
  const [resettingUser, setResettingUser] = useState(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  // LinkedIn Integration States
  const [linkedinStatus, setLinkedinStatus] = useState({ personal: { linked: false }, company: { linked: false } });
  const [facebookStatus, setFacebookStatus] = useState({ linked: false, pageName: '', pageId: '' });
  const [facebookPersonalStatus, setFacebookPersonalStatus] = useState({ linked: false, userName: '', userId: '' });
  const [testMessage, setTestMessage] = useState('Testing Enomai automated posting!');
  const [testUrl, setTestUrl] = useState('https://enomai.com');
  const [publishingTest, setPublishingTest] = useState(false);
  const [testPublishResult, setTestPublishResult] = useState('');
  const [showPublishPreview, setShowPublishPreview] = useState(false);
  const [generatingSuggestion, setGeneratingSuggestion] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState('linkedin_personal');
  const [customDraftPrompt, setCustomDraftPrompt] = useState('');
  const [draftCategory, setDraftCategory] = useState('all');
  const [draftTimeframe, setDraftTimeframe] = useState('any');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [fullStoryOnly, setFullStoryOnly] = useState(true);
  const [draftModelBadge, setDraftModelBadge] = useState('');
  const [draftError, setDraftError] = useState('');

  const isDestinationConnected = useMemo(() => {
    if (selectedProvider === 'linkedin_personal') return !!linkedinStatus.personal?.linked;
    if (selectedProvider === 'linkedin_company') return !!linkedinStatus.company?.linked;
    if (selectedProvider === 'facebook_page') return !!facebookStatus.linked;
    if (selectedProvider === 'facebook_personal') return !!facebookPersonalStatus.linked;
    return false;
  }, [selectedProvider, linkedinStatus, facebookStatus, facebookPersonalStatus]);

  const getDestinationMeta = () => {
    if (selectedProvider === 'linkedin_company') {
      return {
        platform: 'LinkedIn',
        badgeColor: 'bg-[#0A66C2] text-white',
        accountType: 'Company Page',
        accountName: 'Enomai',
        subtext: 'Company Page • Visible to Anyone',
        avatarText: 'in',
        iconBg: 'bg-[#0A66C2]'
      };
    }
    if (selectedProvider === 'facebook_page') {
      return {
        platform: 'Facebook',
        badgeColor: 'bg-[#1877F2] text-white',
        accountType: 'Facebook Page',
        accountName: facebookStatus.pageName || 'Enomai.com',
        subtext: 'Official Page • Public',
        avatarText: 'f',
        iconBg: 'bg-[#1877F2]'
      };
    }
    if (selectedProvider === 'facebook_personal') {
      return {
        platform: 'Facebook',
        badgeColor: 'bg-[#1877F2] text-white',
        accountType: 'Personal Profile',
        accountName: facebookPersonalStatus.userName || 'Connected Profile',
        subtext: 'Personal Profile • Public',
        avatarText: 'f',
        iconBg: 'bg-[#1877F2]'
      };
    }
    return {
      platform: 'LinkedIn',
      badgeColor: 'bg-[#0A66C2] text-white',
      accountType: 'Personal Profile',
      accountName: linkedinStatus.personal?.name || 'Personal Profile',
      subtext: 'Personal Profile • Visible to Anyone',
      avatarText: 'in',
      iconBg: 'bg-[#0A66C2]'
    };
  };

  const getDomainFromUrl = (urlStr) => {
    try {
      if (!urlStr) return '';
      const parsed = new URL(urlStr.startsWith('http') ? urlStr : ('https://' + urlStr));
      return parsed.hostname.replace(/^www\./, '');
    } catch (e) {
      return urlStr;
    }
  };
  const handleSort = (field) => {
    if (userSortField === field) {
      setUserSortOrder(userSortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setUserSortField(field);
      setUserSortOrder('asc');
    }
  };

  const handleInviteUser = async (e) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setInviting(true);
    setInviteMsg('');
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ email: inviteEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setInviteMsg(data.message);
        setInviteLink(data.invite_link || '');
        setCopiedInviteLink(false);
        setInviteEmail('');
        fetchUsers();
        fetchStats();
        fetchLogs();
      } else {
        alert(data.error || 'Failed to invite user');
      }
    } catch (err) {
      alert('Error sending invitation: ' + err.message);
    } finally {
      setInviting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resettingUser || !resetPasswordInput) return;
    setResetMessage('');
    
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/reset-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ userId: resettingUser.id, tempPassword: resetPasswordInput })
      });
      const data = await res.json();
      if (res.ok) {
        setResetMessage(data.message);
        setResetPasswordInput('');
        fetchUsers();
        setTimeout(() => {
          setResettingUser(null);
          setResetMessage('');
        }, 2200);
      } else {
        setResetMessage(`Error: ${data.error}`);
      }
    } catch (err) {
      setResetMessage(`Error: ${err.message}`);
    }
  };

  // Pagination / Limits
  const [visibleLogsCount, setVisibleLogsCount] = useState(50);

  useEffect(() => {
    fetchUsers();
    fetchBlockedDomains();
    fetchLogs();
    fetchStats();
    fetchReports();
    fetchLinkedinStatus();

    // Check URL parameters for OAuth success/error callbacks
    const params = new URLSearchParams(window.location.search);
    if (params.get('linkedin_success')) {
      alert('Successfully authenticated and linked LinkedIn channel!');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('linkedin_error')) {
      alert(`LinkedIn Connection Failed: ${params.get('linkedin_error')}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('facebook_success')) {
      alert('Successfully connected Facebook Page to Enomai!');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('facebook_error')) {
      alert(`Facebook Connection Failed: ${params.get('facebook_error')}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const startSocialOauth = async (endpointPath) => {
    try {
      const token = localStorage.getItem('geo_token');
      const sep = endpointPath.includes('?') ? '&' : '?';
      const res = await fetch(`${endpointPath}${sep}mode=json`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok || !data?.redirectUrl) {
        throw new Error(data?.error || 'Could not initiate social authorization.');
      }
      window.location.href = data.redirectUrl;
    } catch (err) {
      alert(err?.message || 'Social authorization error.');
    }
  };

  const fetchLinkedinStatus = async () => {
    try {
      const token = localStorage.getItem('geo_token');
      fetch('/api/auth/facebook/status', { headers: { 'Authorization': `Bearer ${token}` } }).then(r => r.json()).then(d => setFacebookStatus(d)).catch(console.error);
      fetch('/api/auth/facebook-personal/status', { headers: { 'Authorization': `Bearer ${token}` } }).then(r => r.json()).then(d => setFacebookPersonalStatus(d)).catch(console.error);
      const res = await fetch('/api/auth/linkedin/status', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setLinkedinStatus(data);
      }
    } catch (err) {
      console.error('Failed to retrieve LinkedIn status:', err.message);
    }
  };

  const handleOpenPublishPreview = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!testMessage || !testMessage.trim()) {
      alert('Please enter commentary text or click "Generate Suggested Draft" first.');
      return;
    }
    setTestPublishResult('');
    setShowPublishPreview(true);
  };

  const handleExecutePublish = async () => {
    setPublishingTest(true);
    setTestPublishResult('');
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/auth/linkedin/test-publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          provider: selectedProvider,
          message: testMessage,
          url: testUrl,
          title: 'Enomai AIO Verification',
          description: 'Verified automated posting integration'
        })
      });
      const data = await res.json();
      if (res.ok) {
        let destLabel = 'LinkedIn Personal Profile';
        if (selectedProvider === 'linkedin_company') destLabel = 'LinkedIn Company Page';
        else if (selectedProvider === 'facebook_page') destLabel = 'Facebook Page';
        else if (selectedProvider === 'facebook_personal') destLabel = 'Facebook Personal Profile';
        setTestPublishResult(`Success! Post has been published to your ${destLabel}.`);
        fetchLinkedinStatus();
        setTimeout(() => {
          setShowPublishPreview(false);
        }, 1200);
      } else {
        setTestPublishResult(`Error: ${data.error || 'Failed to post'}`);
      }
    } catch (err) {
      setTestPublishResult(`Error: ${err.message}`);
    } finally {
      setPublishingTest(false);
    }
  };

  const handleGenerateSuggestion = async () => {
    setGeneratingSuggestion(true);
    setTestPublishResult('');
    setDraftError('');
    const controller = new AbortController();
    // Safety abort on client after 92s to give server 90s window to try all models and respond
    const timeoutTimer = setTimeout(() => controller.abort(), 92000);

    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/auth/linkedin/suggest-post', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          customPrompt: customDraftPrompt,
          category: draftCategory,
          timeframe: draftTimeframe,
          startDate: customStartDate,
          endDate: customEndDate,
          requireFullStory: fullStoryOnly
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutTimer);

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setTestMessage(data.suggestion);
        setTestUrl(data.suggestedUrl);
        if (data.modelLabel) {
          setDraftModelBadge(`Verified via ${data.modelLabel}`);
        } else {
          setDraftModelBadge('Verified Response Received');
        }
      } else {
        const errorMsg = data.error || (data.reason ? `There is currently no reply. Reason: ${data.reason}` : 'There is currently no reply and the reason for it: All attempted models failed to provide a validated response.');
        setDraftError(errorMsg);
        alert(errorMsg);
      }
    } catch (err) {
      clearTimeout(timeoutTimer);
      let errorMsg = '';
      if (err.name === 'AbortError') {
        errorMsg = 'There is currently no reply after 90 seconds timeout. Reason: The request timed out waiting for AI models to provide a response.';
      } else {
        errorMsg = `There is currently no reply. Reason: ${err.message}`;
      }
      setDraftError(errorMsg);
      alert(errorMsg);
    } finally {
      setGeneratingSuggestion(false);
    }
  };

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/stats', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to fetch stats:', err.message);
    }
  };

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

  const fetchReports = async () => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/research/list', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setReports(data);
      }
    } catch (err) {
      console.error('Failed to fetch research reports:', err.message);
    }
  };

  const handleSaveEditedUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditSaving(true);
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userId: editingUser.id,
          username: editingUser.username,
          email: editingUser.email,
          tokens_remaining: editingUser.tokens_remaining,
          is_premium: editingUser.is_premium ? 1 : 0,
          is_admin: editingUser.is_admin ? 1 : 0,
          approval_status: editingUser.approval_status,
          mfa_enabled: editingUser.mfa_enabled ? 1 : 0,
          mfa_enforced: editingUser.mfa_enforced ? 1 : 0,
          revoke_sessions: Boolean(editingUser.revoke_sessions)
        })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to update user');
        return;
      }
      setEditingUser(null);
      fetchUsers();
      fetchLogs();
      fetchStats();
    } catch (err) {
      alert('Failed to update user: ' + err.message);
    } finally {
      setEditSaving(false);
    }
  };

  const handleRevokeUserSessions = async (u) => {
    if (!u || u.email === 'isaac.beeri@gmail.com') return;
    if (!window.confirm(`Revoke all active login sessions for ${u.email}? They will be required to sign in again.`)) return;
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/revoke-sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ userId: u.id })
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'Failed to revoke sessions');
        return;
      }
      alert(data.message || 'Active sessions revoked.');
      fetchLogs();
    } catch (err) {
      alert('Failed to revoke sessions: ' + err.message);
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
        fetchStats(); // refresh stats
      }
    } catch (err) {
      console.error('Update failed:', err.message);
    }
  };

  const getEmailDomain = (email) => {
    const str = String(email || '').trim().toLowerCase();
    const idx = str.lastIndexOf('@');
    return idx === -1 ? '' : str.slice(idx + 1).trim();
  };

  const isPublicWebmailDomain = (domain) => {
    const pub = new Set([
      'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
      'msn.com', 'yahoo.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'aol.com'
    ]);
    return pub.has(String(domain || '').toLowerCase());
  };

  const fetchBlockedDomains = async () => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/blocked-domains', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json().catch(() => []);
      if (res.ok && Array.isArray(data)) {
        setBlockedDomains(data);
      }
    } catch (err) {
      console.error('Failed to fetch blocked domains:', err.message);
    }
  };

  const handleUpdateApproval = async (userId, nextStatus, blockDomain = false) => {
    if (blockDomain) setBlockingSubmitting(true);
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/users/approval', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ userId, status: nextStatus, blockDomain })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.blocked_domain) {
          const aff = new Set(Array.isArray(data.affected_user_ids) ? data.affected_user_ids : [userId]);
          setUsers(prev => prev.map(u => (aff.has(u.id) || getEmailDomain(u.email) === data.blocked_domain)
            ? { ...u, approval_status: 'blocked', domain_blocked: true }
            : u
          ));
          fetchBlockedDomains();
        } else {
          setUsers(prev => prev.map(u => u.id === userId ? { ...u, approval_status: nextStatus } : u));
        }
        setApprovalMsg(data.message || `Account status updated to ${nextStatus}.`);
        setBlockingUser(null);
        fetchLogs();
        fetchStats();
      } else {
        alert(data.error || 'Failed to update approval status');
      }
    } catch (err) {
      console.error('Approval update failed:', err.message);
      alert('Failed to update approval status: ' + err.message);
    } finally {
      setBlockingSubmitting(false);
    }
  };

  const handleUnblockDomain = async (domain) => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/blocked-domains/unblock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ domain })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setBlockedDomains(prev => prev.filter(d => String(d.domain).toLowerCase() !== String(domain).toLowerCase()));
        setUsers(prev => prev.map(u => getEmailDomain(u.email) === String(domain).toLowerCase()
          ? { ...u, domain_blocked: false }
          : u
        ));
        setApprovalMsg(data.message || `Domain @${domain} has been unblocked.`);
        fetchLogs();
        fetchStats();
      } else {
        alert(data.error || 'Failed to unblock domain');
      }
    } catch (err) {
      console.error('Domain unblock failed:', err.message);
      alert('Failed to unblock domain: ' + err.message);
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
        fetchStats();
      }
    } catch (err) {
      console.error('Delete failed:', err.message);
    }
  };

  const handleTriggerAgent = async () => {
    setAgentRunning(true);
    setAgentSuccessMsg('');
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/research/trigger', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setAgentSuccessMsg(`Successfully generated a new paper: "${data.report.title}"`);
        fetchReports();
        fetchStats();
        fetchLogs();
      } else {
        alert(data.error || 'Failed to trigger agent');
      }
    } catch (err) {
      console.error('Agent trigger failed:', err.message);
      alert('Network error triggering agent: ' + err.message);
    } finally {
      setAgentRunning(false);
    }
  };

  const handleActivateReport = async (reportId) => {
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/research/activate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ reportId })
      });
      if (res.ok) {
        fetchReports();
        fetchStats();
        fetchLogs();
      }
    } catch (err) {
      console.error('Activate failed:', err.message);
    }
  };

  const handleDeleteReport = async (reportId) => {
    if (!window.confirm('Delete this archived research report? This action is irreversible.')) {
      return;
    }
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/admin/research/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ reportId })
      });
      if (res.ok) {
        setReports(reports.filter(r => r.id !== reportId));
        fetchLogs();
      } else {
        const data = await res.json();
        alert(data.error);
      }
    } catch (err) {
      console.error('Delete report failed:', err.message);
    }
  };

  const approvalCounts = useMemo(() => {
    return users.reduce(
      (acc, u) => {
        const s = String(u.approval_status || 'approved').toLowerCase();
        if (s === 'pending') acc.pending += 1;
        else if (s === 'blocked') acc.blocked += 1;
        else acc.approved += 1;
        return acc;
      },
      { pending: 0, approved: 0, blocked: 0 }
    );
  }, [users]);

  // Filtered & Sorted list
  const sortedUsers = useMemo(() => {
    const filtered = users.filter(u => {
      const emailMatch = String(u.email || '').toLowerCase().includes(userSearch.toLowerCase());
      const st = String(u.approval_status || 'approved').toLowerCase();
      const statusMatch = approvalFilter === 'all' || st === approvalFilter;
      return emailMatch && statusMatch;
    });
    return filtered.sort((a, b) => {
      let valA = a[userSortField];
      let valB = b[userSortField];

      if (userSortField === 'last_activity') {
        valA = new Date(valA || a.created_at);
        valB = new Date(valB || b.created_at);
      } else if (userSortField === 'created_at') {
        valA = new Date(valA);
        valB = new Date(valB);
      } else if (typeof valA === 'string' || typeof valB === 'string') {
        valA = String(valA || '').toLowerCase();
        valB = String(valB || '').toLowerCase();
      }

      if (valA < valB) return userSortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return userSortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [users, userSearch, approvalFilter, userSortField, userSortOrder]);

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between border-b border-slate-200/80 dark:border-white/5 pb-6 gap-6">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
            <Shield className="w-8 h-8 text-primary animate-pulse" />
            Admin Cockpit
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            System administration center. Manage credit levels, audit system actions, and trigger autonomous AI crawls.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-white/5 shrink-0 overflow-x-auto">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeTab === 'users' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Users ({users.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeTab === 'logs' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit Logs ({logs.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('research')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeTab === 'research' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>GEO Research Agent ({reports.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('integrations')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all shrink-0 ${
              activeTab === 'integrations' 
                ? 'bg-white dark:bg-slate-800 text-primary shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            <Plug className="w-4 h-4" />
            <span>Integrations</span>
          </button>
        </div>
      </div>

      {/* Stats Cards Cockpit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl border border-slate-200/60 dark:border-white/5 flex items-center gap-4 bg-gradient-to-br from-primary/5 to-transparent">
          <div className="p-3 bg-primary/10 rounded-xl border border-primary/20 text-primary">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-black text-slate-900 dark:text-white block">{stats.total_users}</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Registered Users</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-slate-200/60 dark:border-white/5 flex items-center gap-4 bg-gradient-to-br from-emerald-500/5 to-transparent">
          <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20 text-emerald-500">
            <Star className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-black text-slate-900 dark:text-white block">{stats.premium_users}</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Premium Members</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-slate-200/60 dark:border-white/5 flex items-center gap-4 bg-gradient-to-br from-amber-500/5 to-transparent">
          <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 text-amber-500">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-black text-slate-900 dark:text-white block">{stats.total_tokens}</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tokens in Circulation</span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl border border-slate-200/60 dark:border-white/5 flex items-center gap-4 bg-gradient-to-br from-indigo-500/5 to-transparent">
          <div className="p-3 bg-indigo-500/10 rounded-xl border border-indigo-500/20 text-indigo-500">
            <FileText className="w-6 h-6" />
          </div>
          <div className="truncate flex-1">
            <span className="text-xs font-black text-slate-900 dark:text-white block truncate" title={stats.active_report_title}>
              {stats.active_report_title}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Research Report</span>
          </div>
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-6 animate-fade-in">
          {approvalCounts.pending > 0 && (
            <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  {approvalCounts.pending} new user {approvalCounts.pending === 1 ? 'account is' : 'accounts are'} waiting for your approval.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setApprovalFilter(approvalFilter === 'pending' ? 'all' : 'pending')}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] transition-colors shadow-sm"
              >
                {approvalFilter === 'pending' ? 'Show All Users' : `Review Pending (${approvalCounts.pending})`}
              </button>
            </div>
          )}

          {approvalMsg && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs flex justify-between items-center">
              <span>{approvalMsg}</span>
              <button onClick={() => setApprovalMsg('')} className="hover:opacity-80">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {blockedDomains.length > 0 && (
            <div className="p-3.5 bg-red-500/5 border border-red-500/20 rounded-xl text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold">
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>Blocked Email Domains ({blockedDomains.length})</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Signups and logins from these domains are automatically blocked.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {blockedDomains.map((d) => (
                  <span
                    key={d.domain}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-red-500/30 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold shadow-sm"
                  >
                    <span>@{d.domain}</span>
                    <button
                      type="button"
                      onClick={() => handleUnblockDomain(d.domain)}
                      className="ml-1 px-1.5 py-0.5 rounded bg-red-500/10 hover:bg-emerald-500 hover:text-white text-red-600 dark:text-red-300 font-sans text-[10px] font-bold uppercase transition-colors"
                      title={`Unblock @${d.domain}`}
                    >
                      Unblock
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Approval Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${users.length})` },
              { id: 'pending', label: `Pending Approval (${approvalCounts.pending})`, highlight: approvalCounts.pending > 0 },
              { id: 'approved', label: `Approved (${approvalCounts.approved})` },
              { id: 'blocked', label: `Blocked (${approvalCounts.blocked})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setApprovalFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                  approvalFilter === tab.id
                    ? 'bg-primary text-white border-primary shadow-sm'
                    : tab.highlight
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                      : 'bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-primary/40'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* User management Controls / Invite form */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter users by email address..."
                className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2 pl-11 pr-4 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors shadow-sm"
              />
            </div>

            <form onSubmit={handleInviteUser} className="flex gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Invite member by email..."
                className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-4 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-primary shadow-sm w-56"
              />
              <button
                type="submit"
                disabled={inviting}
                className="bg-primary hover:bg-primary/95 text-white font-bold text-xs px-4 rounded-xl shadow transition-all flex items-center gap-1.5 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{inviting ? 'Inviting...' : 'Invite'}</span>
              </button>
            </form>
          </div>

          {inviteMsg && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs flex flex-wrap justify-between items-center gap-2">
              <span>{inviteMsg}</span>
              <div className="flex items-center gap-2">
                {inviteLink && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inviteLink);
                      setCopiedInviteLink(true);
                      setTimeout(() => setCopiedInviteLink(false), 2500);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    {copiedInviteLink ? 'Copied Setup Link!' : 'Copy Direct Setup Link'}
                  </button>
                )}
                <button onClick={() => { setInviteMsg(''); setInviteLink(''); }} className="hover:opacity-80">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="glass-panel rounded-2xl overflow-hidden border border-slate-200 dark:border-white/5 shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-100/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider select-none">
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors" onClick={() => handleSort('id')}>
                      <div className="flex items-center gap-1">
                        <span>ID</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors" onClick={() => handleSort('email')}>
                      <div className="flex items-center gap-1">
                        <span>User Email</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors text-center" onClick={() => handleSort('approval_status')}>
                      <div className="flex items-center justify-center gap-1">
                        <span>Approval</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors text-center" onClick={() => handleSort('is_premium')}>
                      <div className="flex items-center justify-center gap-1">
                        <span>Subscription Tier</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors text-center" onClick={() => handleSort('has_agreed_tc')}>
                      <div className="flex items-center justify-center gap-1">
                        <span>T&C Status</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors text-center" onClick={() => handleSort('tokens_remaining')}>
                      <div className="flex items-center justify-center gap-1">
                        <span>Remaining Tokens</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors text-center" onClick={() => handleSort('oauth_provider')}>
                      <div className="flex items-center justify-center gap-1">
                        <span>Auth Type</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors" onClick={() => handleSort('created_at')}>
                      <div className="flex items-center gap-1">
                        <span>Created Date</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 cursor-pointer hover:text-primary transition-colors" onClick={() => handleSort('last_activity')}>
                      <div className="flex items-center gap-1">
                        <span>Last Activity</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </div>
                    </th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/5">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="p-12 text-center text-slate-500">
                        <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-2" />
                        <span>Loading accounts registry...</span>
                      </td>
                    </tr>
                  ) : sortedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-12 text-center text-slate-500 italic">
                        No accounts matched the search criteria.
                      </td>
                    </tr>
                  ) : (
                    sortedUsers.map((u) => (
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

                        {/* Approval Status Badge */}
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center">
                            {(() => {
                              const st = u.email === 'isaac.beeri@gmail.com' || u.is_admin === 1
                                ? 'approved'
                                : String(u.approval_status || 'approved').toLowerCase();
                              if (st === 'pending') {
                                return (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-300">
                                    <Clock className="w-3 h-3" />
                                    <span>Pending</span>
                                  </span>
                                );
                              }
                              if (st === 'blocked' || u.domain_blocked) {
                                return (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400">
                                      <Ban className="w-3 h-3" />
                                      <span>Blocked</span>
                                    </span>
                                    {u.domain_blocked && (
                                      <span className="text-[9px] font-mono text-red-500/80 uppercase tracking-wide">
                                        Domain Blocked
                                      </span>
                                    )}
                                  </div>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Approved</span>
                                </span>
                              );
                            })()}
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
                                   : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-white/5 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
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

                        {/* T&C Agreement Status Column */}
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${
                              u.has_agreed_tc === 1 
                                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400' 
                                : 'bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400'
                            }`}>
                              {u.has_agreed_tc === 1 ? 'Accepted' : 'Pending'}
                            </span>
                          </div>
                        </td>
                        
                        {/* Tokens Remaining adjustment & direct editing controls */}
                        <td className="p-4 text-center">
                          {u.is_premium ? (
                            <span className="inline-flex items-center gap-1 text-emerald-500 font-extrabold text-sm" title="Unlimited premium credits">
                              ∞ <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Unlimited</span>
                            </span>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleUpdateUser(u.id, Math.max(0, u.tokens_remaining - 5), u.is_premium)}
                                className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold transition-all text-[10px] flex items-center justify-center shadow-sm"
                                title="Deduct 5 tokens"
                              >
                                -5
                              </button>
                              <input
                                type="number"
                                value={u.tokens_remaining}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value);
                                  const safeVal = isNaN(val) ? '' : Math.max(0, val);
                                  setUsers(users.map(user => user.id === u.id ? { ...user, tokens_remaining: safeVal } : user));
                                }}
                                onBlur={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  handleUpdateUser(u.id, val, u.is_premium);
                                }}
                                className="w-12 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded px-1 py-0.5 text-center font-mono font-bold text-xs focus:outline-none focus:border-primary shadow-inner"
                              />
                              <button
                                onClick={() => handleUpdateUser(u.id, u.tokens_remaining + 5, u.is_premium)}
                                className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold transition-all text-[10px] flex items-center justify-center shadow-sm"
                                title="Add 5 tokens"
                              >
                                +5
                              </button>
                            </div>
                          )}
                        </td>

                         {/* Auth Type / SSO Provider Badge */}
                         <td className="p-4 text-center">
                           <div className="flex items-center justify-center">
                             {u.oauth_provider === 'google' ? (
                               <span className="px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-[9px] font-bold uppercase tracking-wider text-red-500 flex items-center gap-1">
                                 <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                                   <path d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.2-5.136 4.2A5.64 5.64 0 0 1 8.3 12.96a5.64 5.64 0 0 1 5.69-5.64c2.48 0 4.5 1.7 5.25 4l3.85-3C21.2 4 17 1.8 14 1.8 7.38 1.8 2 7.18 2 13.8s5.38 12 12 12c6.88 0 11.5-4.8 11.5-11.7 0-.8-.1-1.5-.26-2z"/>
                                 </svg>
                                 <span>Google</span>
                               </span>
                             ) : u.oauth_provider === 'microsoft' ? (
                               <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-[9px] font-bold uppercase tracking-wider text-blue-500 flex items-center gap-1">
                                 <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 23 23" fill="currentColor">
                                   <path d="M0 0h11v11H0z" fill="#F25022"/>
                                   <path d="M12 0h11v11H12z" fill="#7FBA00"/>
                                   <path d="M0 12h11v11H0z" fill="#00A4EF"/>
                                   <path d="M12 12h11v11H12z" fill="#FFB900"/>
                                 </svg>
                                 <span>Microsoft</span>
                               </span>
                             ) : (
                               <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                 Local
                               </span>
                             )}
                           </div>
                         </td>

                        <td className="p-4 text-slate-500">{new Date(u.created_at).toLocaleDateString()}</td>

                        <td className="p-4 text-slate-500 font-medium">
                          {u.last_activity 
                            ? `${new Date(u.last_activity).toLocaleDateString()} ${new Date(u.last_activity).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` 
                            : 'No activity yet'}
                        </td>
 
                        <td className="p-4 text-right flex justify-end gap-1.5 items-center">
                          {u.email !== 'isaac.beeri@gmail.com' && u.is_admin !== 1 && (
                            <>
                              {String(u.approval_status || 'approved').toLowerCase() !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApproval(u.id, 'approved')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] uppercase tracking-wide flex items-center gap-1 shadow-sm transition-all"
                                  title="Approve user access"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}
                              {(String(u.approval_status || 'approved').toLowerCase() !== 'blocked' || !u.domain_blocked) && (
                                <button
                                  type="button"
                                  onClick={() => setBlockingUser(u)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500 text-red-600 dark:text-red-400 hover:text-white border border-red-500/30 font-bold text-[10px] uppercase tracking-wide flex items-center gap-1 transition-all"
                                  title={String(u.approval_status || 'approved').toLowerCase() === 'blocked' ? 'Block entire email domain' : 'Block user or entire domain'}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{String(u.approval_status || 'approved').toLowerCase() === 'blocked' ? 'Block Domain' : 'Block'}</span>
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingUser({
                              id: u.id,
                              username: u.username || '',
                              email: u.email || '',
                              tokens_remaining: u.tokens_remaining ?? 5,
                              is_premium: u.is_premium ? 1 : 0,
                              is_admin: u.is_admin ? 1 : 0,
                              approval_status: u.approval_status || 'approved',
                              mfa_enabled: u.mfa_enabled ? 1 : 0,
                              mfa_enforced: u.mfa_enforced ? 1 : 0,
                              revoke_sessions: false
                            })}
                            className="p-2 rounded-lg border border-slate-200 dark:border-white/5 text-slate-400 hover:text-primary hover:bg-primary/5 transition-all"
                            title="Edit user details, tokens, role, 2FA & status"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeUserSessions(u)}
                            disabled={u.email === 'isaac.beeri@gmail.com'}
                            className={`p-2 rounded-lg border border-slate-200 dark:border-white/5 text-slate-400 hover:text-amber-500 hover:bg-amber-500/10 transition-all ${
                              u.email === 'isaac.beeri@gmail.com' ? 'opacity-30 cursor-not-allowed' : ''
                            }`}
                            title="Revoke active sessions"
                          >
                            <LogOut className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setResettingUser(u)}
                            disabled={u.email === 'isaac.beeri@gmail.com'}
                            className={`p-2 rounded-lg border border-slate-200 dark:border-white/5 text-slate-400 hover:text-primary hover:bg-primary/5 transition-all ${
                              u.email === 'isaac.beeri@gmail.com' ? 'opacity-30 cursor-not-allowed' : ''
                            }`}
                            title="Reset Password & 2FA"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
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
        </div>
      ) : activeTab === 'logs' ? (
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-100/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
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
                      <td colSpan={5} className="p-12 text-center text-slate-500 italic font-sans text-xs">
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
                        } else if (log.action === 'BRAND_SAFETY_SCAN') {
                          summary = `Website: ${log.details.url || log.details.website_url} (Safety: ${log.details.safety_score}%, Hallucinations: ${log.details.hallucinations_detected}/${log.details.total_probes})`;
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
                            <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-white/5 text-[9px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide font-sans">
                              {log.action}
                            </span>
                          </td>
                          <td className="p-4 text-slate-600 dark:text-slate-400 font-sans truncate max-w-xs" title={summary}>
                            {summary}
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => setSelectedLog(log)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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
      ) : activeTab === 'research' ? (
        /* GEO Research Tab */
        <div className="space-y-6 animate-fade-in">
          {/* Agent Trigger Toolbar */}
          <div className="glass-panel p-6 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/5 to-transparent flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                <span>GEO Research Agent Control</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trigger a manual search run. The agent will crawl academic journals and news, write a fresh report using multi-engine AI synthesis, set it active, and archive the previous one.
              </p>
            </div>

            <button
              onClick={handleTriggerAgent}
              disabled={agentRunning}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-primary hover:bg-primary/95 text-white shadow-lg transition-all ${
                agentRunning ? 'opacity-50 cursor-not-allowed' : 'hover:scale-[1.02] active:scale-95'
              }`}
            >
              {agentRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Crawling & Synthesizing...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Trigger Agent Run</span>
                </>
              )}
            </button>
          </div>

          {agentSuccessMsg && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2.5">
              <Check className="w-5 h-5 shrink-0" />
              <span>{agentSuccessMsg}</span>
            </div>
          )}

          {/* Research Reports Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">Report Archives</h4>
            <div className="glass-panel rounded-2xl overflow-hidden border border-slate-200 dark:border-white/5 shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-slate-100/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-white/5 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                      <th className="p-4 w-12">ID</th>
                      <th className="p-4">Report Title</th>
                      <th className="p-4">Executive Summary</th>
                      <th className="p-4">Generated Date</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 dark:divide-white/5">
                    {reports.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-slate-500 italic">
                          No research reports generated yet. Click "Trigger Agent Run" to write the first paper.
                        </td>
                      </tr>
                    ) : (
                      reports.map((rep) => (
                        <tr key={rep.id} className="hover:bg-slate-100/20 dark:hover:bg-white/5 transition-colors">
                          <td className="p-4 font-mono font-bold text-slate-400">{rep.id}</td>
                          <td className="p-4 font-bold text-slate-900 dark:text-slate-200">{rep.title}</td>
                          <td className="p-4 text-slate-500 max-w-xs truncate" title={rep.summary}>{rep.summary}</td>
                          <td className="p-4 text-slate-500">{new Date(rep.created_at + ' UTC').toLocaleString()}</td>
                          <td className="p-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide ${
                              rep.status === 'active' 
                                ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-500' 
                                : 'bg-slate-100 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-white/5 dark:text-slate-400'
                            }`}>
                              {rep.status}
                            </span>
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {rep.status === 'archived' && (
                                <button
                                  onClick={() => handleActivateReport(rep.id)}
                                  className="px-2.5 py-1.5 rounded-lg border border-primary/20 bg-primary/5 text-primary hover:bg-primary hover:text-white transition-all text-[10px] font-bold uppercase tracking-wide"
                                  title="Activate and display this report"
                                >
                                  Activate
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteReport(rep.id)}
                                disabled={rep.status === 'active'}
                                className={`p-2 rounded-lg border border-slate-200 dark:border-white/5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/5 dark:hover:bg-red-500/10 transition-all ${
                                  rep.status === 'active' ? 'opacity-30 cursor-not-allowed' : ''
                                }`}
                                title="Delete archived report"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
            </div>
          </div>
        </div>
      </div>
    ) : (
        /* Integrations Tab */
        <div className="space-y-6 animate-fade-in text-left">
          <div className="glass-panel p-6 rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-slate-900/60 shadow-lg space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-white/5 pb-4">
              <div className="p-2.5 bg-blue-500/10 rounded-xl border border-blue-500/20 text-blue-500">
                <Share2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">Social Media Publishing Channels</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Configure automated social media publishing triggers for Enomai search optimization guides across LinkedIn and Facebook Pages.</p>
              </div>
            </div>

            {/* Connection Status Panel */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-5">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Connection Status</h4>
                
                {/* Personal Profile Connection */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Personal Profile</span>
                    <div className={`w-2.5 h-2.5 rounded-full ${linkedinStatus.personal?.linked ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {linkedinStatus.personal?.linked ? 'Connected' : 'Not Connected'}
                      </span>
                      {linkedinStatus.personal?.linked && (
                        <span className="text-[9px] font-semibold text-slate-400 block font-mono truncate">
                          {linkedinStatus.personal.urn}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => startSocialOauth('/api/auth/linkedin?type=personal')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                        linkedinStatus.personal?.linked 
                          ? 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300' 
                          : 'bg-primary hover:bg-primary/90 text-white shadow-md shadow-primary/10'
                      }`}
                    >
                      {linkedinStatus.personal?.linked ? 'Reconnect' : 'Connect Profile'}
                    </button>
                  </div>
                </div>

                {/* Company Page Connection */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Company Page</span>
                    <div className={`w-2.5 h-2.5 rounded-full ${linkedinStatus.company?.linked ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {linkedinStatus.company?.linked ? 'Connected' : 'Not Connected'}
                      </span>
                      {linkedinStatus.company?.linked && (
                        <span className="text-[9px] font-semibold text-slate-400 block font-mono truncate">
                          {linkedinStatus.company.urn}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => startSocialOauth('/api/auth/linkedin?type=company')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                        linkedinStatus.company?.linked 
                          ? 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300' 
                          : 'bg-blue-650 hover:bg-blue-600 text-white shadow-md shadow-blue-500/10'
                      }`}
                    >
                      {linkedinStatus.company?.linked ? 'Reconnect' : 'Connect Page'}
                    </button>
                  </div>
                </div>

                {/* Facebook Page Connection */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Facebook Page</span>
                    <div className={`w-2.5 h-2.5 rounded-full ${facebookStatus.linked ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {facebookStatus.linked ? (facebookStatus.pageName || 'Connected') : 'Not Connected'}
                      </span>
                      {facebookStatus.linked && facebookStatus.pageId && (
                        <span className="text-[9px] font-semibold text-slate-400 block font-mono truncate">
                          ID: {facebookStatus.pageId}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => startSocialOauth('/api/auth/facebook')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                        facebookStatus.linked 
                          ? 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300' 
                          : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/10'
                      }`}
                    >
                      {facebookStatus.linked ? 'Reconnect' : 'Connect Facebook'}
                    </button>
                  </div>
                </div>

                {/* Facebook Personal Profile Connection */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-slate-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Facebook Profile</span>
                    <div className={`w-2.5 h-2.5 rounded-full ${facebookPersonalStatus.linked ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {facebookPersonalStatus.linked ? (facebookPersonalStatus.userName || 'Connected Profile') : 'Not Connected'}
                      </span>
                      {facebookPersonalStatus.linked && facebookPersonalStatus.userId && (
                        <span className="text-[9px] font-semibold text-slate-400 block font-mono truncate">
                          ID: {facebookPersonalStatus.userId}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => startSocialOauth('/api/auth/facebook-personal')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all ${
                        facebookPersonalStatus.linked 
                          ? 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300' 
                          : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/10'
                      }`}
                    >
                      {facebookPersonalStatus.linked ? 'Reconnect' : 'Connect Facebook Profile'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Test Publishing Channel */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Publishing & Drafting Channel</h4>
                </div>

                {/* Suggested Draft Prompt & Filter Options Panel */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40 space-y-3 shadow-inner">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span>Suggested Draft Generator Options</span>
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-[10px] font-semibold text-slate-600 dark:text-slate-400 select-none">
                      <input
                        type="checkbox"
                        checked={fullStoryOnly}
                        onChange={(e) => setFullStoryOnly(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-700 text-primary focus:ring-primary h-3.5 w-3.5"
                      />
                      <span>Full Story Only (No Abstracts/Paywalls)</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Admin Search Instructions / Topic Focus (Optional)
                    </label>
                    <input
                      type="text"
                      value={customDraftPrompt}
                      onChange={(e) => setCustomDraftPrompt(e.target.value)}
                      placeholder="e.g. Focus on latest AI search visibility research & e-commerce trends..."
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-primary shadow-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                      Content Source Category
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: '🌐 All Categories' },
                        { id: 'research', label: '🔬 Research' },
                        { id: 'news', label: '📰 News' },
                        { id: 'websites', label: '💻 Websites' }
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setDraftCategory(cat.id)}
                          className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${
                            draftCategory === cat.id
                              ? 'bg-primary text-white shadow-sm'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                      Time Frame Filter
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'any', label: '🌐 Any Time' },
                        { id: '24h', label: '⚡ Last 24 Hours' },
                        { id: '7d', label: '📅 Last 7 Days' },
                        { id: '1m', label: '📆 Last Month' },
                        { id: 'custom', label: '🗓️ Custom Range' }
                      ].map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          onClick={() => setDraftTimeframe(tf.id)}
                          className={`px-3 py-1 text-[10px] font-bold rounded-lg transition-all ${
                            draftTimeframe === tf.id
                              ? 'bg-primary text-white shadow-sm'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draftTimeframe === 'custom' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                          Start Date
                        </label>
                        <input
                          type="date"
                          value={customStartDate}
                          onChange={(e) => setCustomStartDate(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-1.5 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary shadow-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                          End Date
                        </label>
                        <input
                          type="date"
                          value={customEndDate}
                          onChange={(e) => setCustomEndDate(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-1.5 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary shadow-sm"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleGenerateSuggestion}
                    disabled={generatingSuggestion}
                    className="w-full py-2.5 px-3 bg-gradient-to-r from-primary to-indigo-600 hover:from-primary/90 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingSuggestion ? 'Discovering & Drafting (Multi-Model Resilient Fallback)...' : '⚡ Generate Suggested Draft'}</span>
                  </button>

                  {draftModelBadge && !draftError && (
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/30 rounded-lg py-1 px-2.5">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{draftModelBadge}</span>
                    </div>
                  )}

                  {draftError && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 rounded-xl text-rose-700 dark:text-rose-300 text-xs font-medium space-y-1">
                      <p className="font-bold flex items-center gap-1.5"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> Notice: Model Response Issue</p>
                      <p className="text-[11px] leading-relaxed break-words">{draftError}</p>
                    </div>
                  )}
                </div>

                <form onSubmit={handleOpenPublishPreview} className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Posting Destination</label>
                    <select
                      value={selectedProvider}
                      onChange={(e) => setSelectedProvider(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                    >
                      <option value="linkedin_personal" disabled={!linkedinStatus.personal?.linked}>
                        LinkedIn Personal Profile {linkedinStatus.personal?.linked ? '(Connected)' : '(Not Connected)'}
                      </option>
                      <option value="linkedin_company" disabled={!linkedinStatus.company?.linked}>
                        LinkedIn Company Page {linkedinStatus.company?.linked ? '(Connected)' : '(Not Connected)'}
                      </option>
                      <option value="facebook_page" disabled={!facebookStatus.linked}>
                        Facebook Page {facebookStatus.linked ? `(${facebookStatus.pageName || 'Connected'})` : '(Not Connected)'}
                      </option>
                      <option value="facebook_personal" disabled={!facebookPersonalStatus.linked}>
                        Facebook Personal Profile {facebookPersonalStatus.linked ? `(${facebookPersonalStatus.userName || 'Connected'})` : '(Not Connected)'}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Commentary text</label>
                    <textarea
                      rows={3}
                      value={testMessage}
                      onChange={(e) => setTestMessage(e.target.value)}
                      placeholder="Write your post commentary..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none resize-y"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Article URL attachment (Optional)</label>
                    <input
                      type="text"
                      value={testUrl}
                      onChange={(e) => setTestUrl(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>

                  {testUrl && testUrl.trim().length > 0 && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/60 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                        <span className="text-base">🌐</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold text-primary tracking-wider uppercase block">Website Teaser Preview</span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block truncate">{testUrl}</span>
                        <span className="text-[9px] font-medium text-slate-400 block truncate">Teaser image & metadata will be dynamically attached to Facebook & LinkedIn posts</span>
                      </div>
                    </div>
                  )}

                  {!showPublishPreview ? (
                    <button
                      type="button"
                      onClick={handleOpenPublishPreview}
                      disabled={publishingTest}
                      className="w-full px-4 py-2.5 bg-primary hover:bg-primary/95 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Publication</span>
                    </button>
                  ) : (() => {
                    const destMeta = getDestinationMeta();
                    const domain = getDomainFromUrl(testUrl);
                    return (
                      <div className="rounded-2xl border-2 border-primary/40 bg-white dark:bg-slate-900 p-4 shadow-xl space-y-3.5 animate-scale-up text-left">
                        {/* Frame Header */}
                        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-white/10">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-primary uppercase tracking-widest">
                              Post Publication Preview
                            </span>
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${destMeta.badgeColor}`}>
                              {destMeta.platform}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowPublishPreview(false)}
                            disabled={publishingTest}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg transition-colors"
                            title="Cancel & close preview"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Realistic Social Post Frame */}
                        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950 p-3.5 space-y-3">
                          {/* Account Header */}
                          <div className="flex items-start gap-2.5">
                            <div className={`w-9 h-9 rounded-full ${destMeta.iconBg} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm uppercase`}>
                              {destMeta.avatarText}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                                  {destMeta.accountName}
                                </span>
                                <span className="text-[10px] font-medium text-slate-400">• Just now</span>
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <span>{destMeta.subtext}</span>
                                <span>•</span>
                                <Globe className="w-2.5 h-2.5 inline" />
                              </div>
                            </div>
                          </div>

                          {/* Commentary Text */}
                          <div className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-text">
                            {testMessage}
                          </div>

                          {/* Attached Link Card Preview */}
                          {testUrl && testUrl.trim().length > 0 && (
                            <div className="rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden bg-white dark:bg-slate-900/60">
                              <div className="h-24 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex flex-col items-center justify-center text-slate-400 border-b border-slate-200 dark:border-white/5 relative p-3 text-center">
                                <div className="w-8 h-8 rounded-xl bg-white/90 dark:bg-slate-800 shadow-sm flex items-center justify-center mb-1 text-primary">
                                  <Globe className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full px-3">
                                  {domain}
                                </span>
                              </div>
                              <div className="p-2.5 space-y-0.5">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                  {domain}
                                </span>
                                <a
                                  href={testUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:text-primary dark:hover:text-primary transition-colors flex items-center gap-1"
                                >
                                  <span className="truncate">{testUrl}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                                </a>
                              </div>
                            </div>
                          )}

                          {/* Social Reactions Bar */}
                          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 flex items-center justify-around text-slate-400 dark:text-slate-500 text-[11px] select-none py-0.5">
                            <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span>Like</span>
                            </div>
                            <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Comment</span>
                            </div>
                            <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Share</span>
                            </div>
                          </div>
                        </div>

                        {/* Target Destination & Confirmation Notice */}
                        <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-blue-500 shrink-0" />
                          <span>
                            Target destination: <strong>{destMeta.platform} ({destMeta.accountType})</strong>. Click Approve to publish live.
                          </span>
                        </div>

                        {/* Action Buttons: Cancel and Approve Publication */}
                        <div className="flex items-center justify-end gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowPublishPreview(false)}
                            disabled={publishingTest}
                            className="px-4 py-2 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 transition-all disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleExecutePublish}
                            disabled={publishingTest}
                            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {publishingTest ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Publishing Post...</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve Publication</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {testPublishResult && (
                    <div className={`p-3 rounded-xl text-[11px] leading-relaxed border ${
                      testPublishResult.startsWith('Success') 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400' 
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                    }`}>
                      {testPublishResult}
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Publication Preview Frame & Approval Modal */}
      {showPublishPreview && (() => {
        const destMeta = getDestinationMeta();
        const domain = getDomainFromUrl(testUrl);
        return (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-lg p-6 relative shadow-2xl animate-scale-up text-left flex flex-col max-h-[90vh]">
              {/* Header */}
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-white/10 mb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">
                      Post Publication Preview
                    </span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${destMeta.badgeColor}`}>
                      {destMeta.platform}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Confirm & Approve Social Broadcast
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!publishingTest) setShowPublishPreview(false);
                  }}
                  disabled={publishingTest}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Preview Body */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-4">
                {/* Simulated Social Post Frame */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 p-4 shadow-sm space-y-3">
                  {/* Account Header */}
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-full ${destMeta.iconBg} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm uppercase`}>
                      {destMeta.avatarText}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                          {destMeta.accountName}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400">• Just now</span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <span>{destMeta.subtext}</span>
                        <span>•</span>
                        <Globe className="w-2.5 h-2.5 inline" />
                      </div>
                    </div>
                  </div>

                  {/* Commentary Text */}
                  <div className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-text">
                    {testMessage}
                  </div>

                  {/* Attached Link Card Preview */}
                  {testUrl && testUrl.trim().length > 0 && (
                    <div className="rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden bg-slate-50 dark:bg-slate-900/60">
                      <div className="h-28 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex flex-col items-center justify-center text-slate-400 border-b border-slate-200 dark:border-white/5 relative p-4 text-center">
                        <div className="w-9 h-9 rounded-xl bg-white/90 dark:bg-slate-800 shadow-sm flex items-center justify-center mb-1.5 text-primary">
                          <Globe className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full px-4">
                          {domain}
                        </span>
                      </div>
                      <div className="p-3 space-y-1">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                          {domain}
                        </span>
                        <a
                          href={testUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-primary dark:hover:text-primary transition-colors flex items-center gap-1"
                        >
                          <span className="truncate">{testUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                        </a>
                        <span className="text-[9px] font-medium text-slate-400 block">
                          Live image thumbnail and metadata will be rendered by {destMeta.platform}.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Mock Engagement Bar */}
                  <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-around text-slate-400 dark:text-slate-500 text-[11px] select-none py-0.5">
                    <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>Like</span>
                    </div>
                    <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Comment</span>
                    </div>
                    <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </div>
                  </div>
                </div>

                {/* Target Notice */}
                <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>
                    Ready to broadcast to <strong>{destMeta.platform} ({destMeta.accountType})</strong>. Review the draft above before confirming publication.
                  </span>
                </div>

                {/* Status or Error inside Modal */}
                {testPublishResult && (
                  <div className={`p-3 rounded-xl text-xs leading-relaxed border ${
                    testPublishResult.startsWith('Success')
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                  }`}>
                    {testPublishResult}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-3.5 mt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPublishPreview(false)}
                  disabled={publishingTest}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecutePublish}
                  disabled={publishingTest}
                  className="px-5 py-2 bg-primary hover:bg-primary/95 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {publishingTest ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Publishing Post...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Publication</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Log Payload Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-lg p-6 relative shadow-2xl animate-scale-up text-left flex flex-col max-h-[80vh]">
            <button 
              onClick={() => setSelectedLog(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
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

      {/* Block User / Entire Domain Modal */}
      {blockingUser && (() => {
        const targetDom = getEmailDomain(blockingUser.email);
        const alreadyUserBlocked = String(blockingUser.approval_status || 'approved').toLowerCase() === 'blocked';
        const domainPeerCount = targetDom
          ? users.filter(x => x.email !== 'isaac.beeri@gmail.com' && x.is_admin !== 1 && getEmailDomain(x.email) === targetDom).length
          : 0;
        const publicProviderWarn = isPublicWebmailDomain(targetDom);
        return (
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5 text-left relative animate-scale-up">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Ban className="w-5 h-5 text-red-500" />
                  <span>Block Access</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setBlockingUser(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-xl border border-slate-200/70 dark:border-white/5 space-y-1">
                <p>
                  <strong>Target Account:</strong>{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">{blockingUser.email}</span>
                </p>
                {targetDom && (
                  <p>
                    <strong>Email Domain:</strong>{' '}
                    <span className="font-mono font-semibold text-red-600 dark:text-red-400">@{targetDom}</span>{' '}
                    ({domainPeerCount} {domainPeerCount === 1 ? 'account' : 'accounts'} in directory)
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {!alreadyUserBlocked && (
                  <button
                    type="button"
                    disabled={blockingSubmitting}
                    onClick={() => handleUpdateApproval(blockingUser.id, 'blocked', false)}
                    className="w-full text-left p-3.5 rounded-xl border border-red-500/30 bg-red-500/5 hover:bg-red-500/15 transition-all space-y-1 disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-red-600 dark:text-red-400 uppercase tracking-wide flex items-center gap-1.5">
                        <Ban className="w-3.5 h-3.5" />
                        <span>Block This User Only</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">Single Account</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Blocks only <span className="font-mono">{blockingUser.email}</span>. Other users from <span className="font-mono">@{targetDom || 'this domain'}</span> are not affected.
                    </p>
                  </button>
                )}

                {targetDom && (
                  <button
                    type="button"
                    disabled={blockingSubmitting}
                    onClick={() => handleUpdateApproval(blockingUser.id, 'blocked', true)}
                    className="w-full text-left p-3.5 rounded-xl border border-red-600/50 bg-red-600/10 hover:bg-red-600/20 transition-all space-y-1.5 disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-red-700 dark:text-red-300 uppercase tracking-wide flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5" />
                        <span>Block Entire Domain (@{targetDom})</span>
                      </span>
                      <span className="text-[10px] font-bold uppercase text-red-500">Domain-Wide</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Blocks this user, all {domainPeerCount} existing <span className="font-mono">@{targetDom}</span> {domainPeerCount === 1 ? 'account' : 'accounts'}, and all future registrations from <span className="font-mono">@{targetDom}</span>.
                    </p>
                    {publicProviderWarn && (
                      <p className="text-[10px] font-bold text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                        Warning: @{targetDom} is a public webmail provider. Blocking this domain will block ALL users with @{targetDom} emails.
                      </p>
                    )}
                  </button>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={blockingSubmitting}
                  onClick={() => setBlockingUser(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-xs text-slate-600 dark:text-slate-300 font-bold transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Password & 2FA Reset Modal */}
      {resettingUser && (
        <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-6 text-left relative animate-scale-up">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-primary" />
                <span>Reset User Auth</span>
              </h3>
              <button 
                onClick={() => {
                  setResettingUser(null);
                  setResetPasswordInput('');
                  setResetMessage('');
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-950/30 p-3 rounded-xl border border-slate-200/50 dark:border-white/5">
              <p>
                <strong>User Email:</strong> <span className="font-semibold text-slate-800 dark:text-slate-200">{resettingUser.email}</span>
              </p>
              <p className="text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider">
                ⚠️ Warning: This will immediately delete the user's current 2FA Authenticator key. The user will be required to register a brand new MFA key at their next login attempt.
              </p>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wide">
                  New Temporary Password
                </label>
                <input
                  type="text"
                  required
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="e.g. TempPass123!"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary transition-colors"
                />
              </div>

              {resetMessage && (
                <div className={`p-3 rounded-xl text-xs leading-relaxed ${
                  resetMessage.includes('Error')
                    ? 'bg-rose-500/10 border border-rose-500/20 text-rose-500'
                    : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                }`}>
                  {resetMessage}
                </div>
              )}

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResettingUser(null);
                    setResetPasswordInput('');
                    setResetMessage('');
                  }}
                  className="px-4 py-2 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl text-xs text-slate-500 dark:text-slate-300 font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resettingUser.email === 'isaac.beeri@gmail.com' || !resetPasswordInput}
                  className="px-4 py-2 bg-primary hover:bg-primary/95 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-primary/20 flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Confirm Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Full Details Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-primary" />
                <span>Edit Account #{editingUser.id}</span>
              </h3>
              <button type="button" onClick={() => setEditingUser(null)} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditedUser} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 uppercase mb-1">Username</label>
                  <input
                    type="text"
                    value={editingUser.username}
                    onChange={(e) => setEditingUser({ ...editingUser, username: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 uppercase mb-1">Email</label>
                  <input
                    type="email"
                    disabled={editingUser.email === 'isaac.beeri@gmail.com'}
                    value={editingUser.email}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 uppercase mb-1">Tokens</label>
                  <input
                    type="number"
                    min="0"
                    value={editingUser.tokens_remaining}
                    onChange={(e) => setEditingUser({ ...editingUser, tokens_remaining: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 uppercase mb-1">Tier</label>
                  <select
                    value={editingUser.is_premium ? 1 : 0}
                    onChange={(e) => setEditingUser({ ...editingUser, is_premium: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value={0}>Free</option>
                    <option value={1}>Premium</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 uppercase mb-1">Access Status</label>
                  <select
                    disabled={editingUser.email === 'isaac.beeri@gmail.com'}
                    value={editingUser.approval_status}
                    onChange={(e) => setEditingUser({ ...editingUser, approval_status: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white disabled:opacity-50"
                  >
                    <option value="approved">Approved</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={editingUser.email === 'isaac.beeri@gmail.com'}
                    checked={Boolean(editingUser.is_admin)}
                    onChange={(e) => setEditingUser({ ...editingUser, is_admin: e.target.checked ? 1 : 0 })}
                  />
                  <span>Admin Privileges</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingUser.mfa_enabled)}
                    onChange={(e) => setEditingUser({ ...editingUser, mfa_enabled: e.target.checked ? 1 : 0 })}
                  />
                  <span>2FA Enabled</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingUser.mfa_enforced)}
                    onChange={(e) => setEditingUser({ ...editingUser, mfa_enforced: e.target.checked ? 1 : 0 })}
                  />
                  <span>Enforce 2FA on Next Login</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-400 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={editingUser.email === 'isaac.beeri@gmail.com'}
                    checked={Boolean(editingUser.revoke_sessions)}
                    onChange={(e) => setEditingUser({ ...editingUser, revoke_sessions: e.target.checked })}
                  />
                  <span>Revoke Active Sessions</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
                <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold">
                  Cancel
                </button>
                <button type="submit" disabled={editSaving} className="px-4 py-2 rounded-lg bg-primary text-white font-bold">
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
