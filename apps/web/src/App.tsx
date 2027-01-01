import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { Activity as ActivityIcon, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bell, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Code2, Download, ExternalLink, FileText, FolderKanban, Github, LayoutDashboard, ListChecks, LogOut, Menu, MoreHorizontal, Pencil, Plus, Search, Settings, Settings2, ShieldCheck, Sparkles, Trash2, Upload, Users, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Activity, DashboardStats, MilestoneItem, NotificationItem, Project, ProjectOutputFile, ProjectStatus, TaskItem, TaskStatus, TeamMember } from '@repopulse/shared';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const SOCKET_URL = API.replace(/\/api\/?$/, '');
type User = TeamMember;
type Page = 'Overview' | 'All Projects' | 'Team Members' | 'Tasks & Milestones' | 'Activities' | 'Calendar' | 'Reports' | 'Notifications' | 'Settings';
const nav = [{ name: 'Overview' as Page, icon: LayoutDashboard }, { name: 'All Projects' as Page, icon: FolderKanban }, { name: 'Team Members' as Page, icon: Users }, { name: 'Tasks & Milestones' as Page, icon: ListChecks }, { name: 'Activities' as Page, icon: ActivityIcon }, { name: 'Calendar' as Page, icon: CalendarDays }, { name: 'Reports' as Page, icon: BarChart3 }, { name: 'Notifications' as Page, icon: Bell }, { name: 'Settings' as Page, icon: Settings }];
const statusColors: Record<ProjectStatus,string> = { 'Planning': '#8b9bb3', 'In Progress': '#3679ed', 'Completed': '#1aaa81', 'On Hold': '#ee9a3b' };
const date = (v: string) => new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const formatBytes = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;
const canPreview = (mime: string) => mime.startsWith('image/') || mime === 'application/pdf' || mime.startsWith('text/');
const initials = (name: string) => name.split(/\s+/).map(n => n[0]).slice(0,2).join('').toUpperCase();
const colors = ['#dcecff','#f1e6ff','#ffeadf','#e0f4e9','#fff1d8'];

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('rp_token') || '');
  const [user, setUser] = useState<User | null>(() => { try { return JSON.parse(localStorage.getItem('rp_user') || 'null'); } catch { return null; } });
  const [page, setPage] = useState<Page>('Overview'); const [mobileNav, setMobileNav] = useState(false);
  const [stats, setStats] = useState<DashboardStats>({ totalProjects: 0, inProgress: 0, completed: 0, teamMembers: 0 });
  const [projects, setProjects] = useState<Project[]>([]); const [members, setMembers] = useState<TeamMember[]>([]); const [activities, setActivities] = useState<Activity[]>([]); const [tasks, setTasks] = useState<TaskItem[]>([]); const [milestones, setMilestones] = useState<MilestoneItem[]>([]); const [notifications, setNotifications] = useState<NotificationItem[]>([]); const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(false); const [toast, setToast] = useState(''); const [search, setSearch] = useState(''); const [filter, setFilter] = useState('All'); const [modal, setModal] = useState<'project'|'member'|null>(null); const [editingProject, setEditingProject] = useState<Project | null>(null); const [detailsProjectId, setDetailsProjectId] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login'|'register'>('login'); const [authError, setAuthError] = useState('');
  const request = useCallback(async (path: string, options: RequestInit = {}) => { const response = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } }); if (response.status === 401 && token) { localStorage.removeItem('rp_token'); localStorage.removeItem('rp_user'); setToken(''); setUser(null); throw new Error('Please sign in again.'); } if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || 'Request failed.'); } return response.status === 204 ? null : response.json(); }, [token]);
  const refresh = useCallback(async () => { if (!token) return; setLoading(true); try { const [d, p, m, a, r, t, ms, n] = await Promise.all([request('/dashboard'), request('/projects'), request('/team'), request('/activities'), request('/reports'), request('/tasks'), request('/milestones'), request('/notifications')]); setStats(d.stats); setProjects(Array.isArray(p) ? p : p.items || []); setMembers(m); setActivities(Array.isArray(a) ? a : a.items || []); setReport(r); setTasks(t); setMilestones(ms); setNotifications(n); } catch (e) { showToast((e as Error).message); } finally { setLoading(false); } }, [request, token]);
  useEffect(() => { if (token) refresh(); }, [token, refresh]);
  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['polling', 'websocket'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
    });
    const onConnect = () => console.log('Socket connected:', socket.id);
    const onConnectError = (err: Error) => console.warn('Socket connection error:', err.message);
    const onDisconnect = (reason: string) => console.log('Socket disconnected:', reason);
    const onWorkspaceUpdated = () => { void refresh(); };
    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.on('disconnect', onDisconnect);
    socket.on('workspace:updated', onWorkspaceUpdated);
    return () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
      socket.off('disconnect', onDisconnect);
      socket.off('workspace:updated', onWorkspaceUpdated);
      socket.disconnect();
    };
  }, [token, refresh]);
  const showToast = (m: string) => { setToast(m); window.setTimeout(() => setToast(''), 3200); };
  const handleAuth = async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); setAuthError(''); const fd = new FormData(e.currentTarget); try { const data = await request('/auth/' + authMode, { method: 'POST', body: JSON.stringify({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password') }) }); localStorage.setItem('rp_token', data.token); localStorage.setItem('rp_user', JSON.stringify(data.user)); setUser(data.user); setToken(data.token); } catch (err) { setAuthError((err as Error).message); } };
  const signOut = () => { localStorage.removeItem('rp_token'); localStorage.removeItem('rp_user'); setToken(''); setUser(null); };
  const uploadFiles = async (projectId: string, files: FileList | File[]) => {
    const fd = new FormData();
    Array.from(files).forEach(f => fd.append('files', f));
    const response = await fetch(`${API}/projects/${projectId}/files`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.message || 'Upload failed.');
    }
    showToast('Files uploaded.');
    await refresh();
  };
  const downloadFile = async (projectId: string, file: ProjectOutputFile, preview = false) => {
    const response = await fetch(`${API}/projects/${projectId}/files/${file._id}/download${preview ? '?preview=1' : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      showToast('Could not download file.');
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    if (preview) {
      window.open(url, '_blank', 'noopener');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      a.click();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const deleteFile = async (projectId: string, fileId: string) => {
    if (!window.confirm('Delete this uploaded file?')) return;
    try {
      await request(`/projects/${projectId}/files/${fileId}`, { method: 'DELETE' });
      showToast('File removed.');
      await refresh();
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const saveProject = async (data: any, files?: File[]) => {
    if (editingProject) {
      await request(`/projects/${editingProject._id}`, { method: 'PATCH', body: JSON.stringify(data) });
      if (files && files.length) await uploadFiles(editingProject._id, files);
      setEditingProject(null); setModal(null); showToast('Project updated successfully.');
    } else {
      const created = await request('/projects', { method: 'POST', body: JSON.stringify(data) });
      if (files && files.length && created?._id) await uploadFiles(created._id, files);
      setModal(null); showToast('Project registered successfully.');
    }
    await refresh();
  };
  const saveMember = async (data: any) => { await request('/team', { method: 'POST', body: JSON.stringify(data) }); setModal(null); showToast('Team member added.'); await refresh(); };
  const deleteProject = async (id: string) => { if (!window.confirm('Remove this project?')) return; try { await request(`/projects/${id}`, { method: 'DELETE' }); showToast('Project removed.'); refresh(); } catch (e) { showToast((e as Error).message); } };
  const deleteMember = async (id: string) => { if (!window.confirm('Remove this team member?')) return; try { await request(`/team/${id}`, { method: 'DELETE' }); showToast('Team member removed.'); refresh(); } catch (e) { showToast((e as Error).message); } };
  const archiveProject = async (id: string, archived: boolean) => { if (!window.confirm(archived ? 'Archive this project?' : 'Restore this project to active workspace?')) return; try { await request(`/projects/${id}/archive`, { method: 'PATCH', body: JSON.stringify({ archived }) }); setDetailsProjectId(null); showToast(archived ? 'Project archived.' : 'Project restored.'); await refresh(); } catch (e) { showToast((e as Error).message); } };
  const duplicateProject = async (id: string) => { if (!window.confirm('Create a copy of this project?')) return; try { await request(`/projects/${id}/duplicate`, { method: 'POST' }); setDetailsProjectId(null); showToast('Project duplicated.'); await refresh(); } catch (e) { showToast((e as Error).message); } };
  const visibleProjects = useMemo(() => projects.filter(p => (filter === 'Archived' ? Boolean(p.archived) : !p.archived && (filter === 'All' || p.status === filter)) && `${p.name} ${p.creator}`.toLowerCase().includes(search.toLowerCase())), [projects,filter,search]);
  const exportCsv = () => { const rows = [['Name','Creator','GitHub URL','Default Branch','Start date','End date','Status'], ...projects.map(p => [p.name,p.creator,p.githubUrl,p.defaultBranch || 'main',p.startDate,p.endDate,p.status])]; const csv = rows.map(r => r.map(v => `"${String(v).replaceAll('"','""')}"`).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'repopulse-projects.csv'; a.click(); URL.revokeObjectURL(a.href); };
  const detailsProject = useMemo(() => projects.find(p => p._id === detailsProjectId) || null, [projects, detailsProjectId]);
  if (!token || !user) return <AuthScreen mode={authMode} onMode={setAuthMode} onSubmit={handleAuth} error={authError} />;
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}><div className="brand"><div className="brand-mark"><ActivityIcon size={20} strokeWidth={2.6}/></div><span>repo<span className="brand-blue">pulse</span></span></div><div className="workspace"><div className="workspace-icon"><Code2 size={17}/></div><div><div className="workspace-name">Engineering</div><div className="workspace-sub">Workspace</div></div><ChevronDown size={15} className="workspace-chevron"/></div><div className="nav-label">WORKSPACE</div><nav>{nav.map(item => <button key={item.name} className={`nav-item ${page === item.name ? 'active' : ''}`} onClick={() => { setPage(item.name); setMobileNav(false); }}><item.icon size={18}/><span>{item.name}</span>{item.name === 'All Projects' && <span className="nav-count">{stats.totalProjects}</span>}</button>)}</nav><div className="sidebar-bottom"><div className="sidebar-help"><div className="help-icon"><CircleHelp size={17}/></div><div><strong>Need a hand?</strong><small>Visit our help center</small></div><ArrowRight size={15}/></div><div className="side-profile"><Avatar name={user.name} size="sm"/><div className="profile-details"><strong>{user.name}</strong><small>{user.role}</small></div><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={17}/></button></div></div></aside>
    {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
    <main className="main-area"><header className="topbar"><button className="icon-button menu-toggle" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle menu"><Menu size={21}/></button><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{page}</strong></div><div className="topbar-actions"><div className="top-date"><CalendarDays size={15}/>{new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</div><button className="icon-button notification" aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar"><Avatar name={user.name} size="sm"/></div></div></header>
      <div className="content">{page === 'Overview' && <Overview userName={user.name} stats={stats} projects={projects} activities={activities} loading={loading} setPage={setPage} onAdd={() => { setEditingProject(null); setModal('project'); }} />}{page === 'All Projects' && <Projects projects={visibleProjects} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onAdd={() => { setEditingProject(null); setModal('project'); }} onDetails={(p: Project) => setDetailsProjectId(p._id)} onEdit={(p: Project) => { setEditingProject(p); setModal('project'); }} onDelete={deleteProject} />}{page === 'Team Members' && <Team members={members} currentId={user._id} isAdmin={user.role === 'Admin'} onAdd={() => setModal('member')} onDelete={deleteMember}/ >}{page === 'Tasks & Milestones' && <TasksPage projects={projects} tasks={tasks} milestones={milestones} onRequest={request} onRefresh={refresh} showToast={showToast}/>}{page === 'Activities' && <Activities activities={activities}/ >}{page === 'Calendar' && <CalendarPage projects={projects}/>}{page === 'Reports' && <Reports report={report} projects={projects} onExport={exportCsv}/ >}{page === 'Notifications' && <NotificationsPage notifications={notifications} onRequest={request} onRefresh={refresh}/>}{page === 'Settings' && <SettingsPage user={user} stats={stats} onRequest={request} onUserUpdate={(u: User) => { setUser(u); localStorage.setItem('rp_user', JSON.stringify(u)); }} onSignOut={signOut} showToast={showToast}/>}</div>
    </main>{detailsProject && <ProjectDetailsModal project={detailsProject} onClose={() => setDetailsProjectId(null)} onEdit={() => { setEditingProject(detailsProject); setDetailsProjectId(null); setModal('project'); }} onArchive={() => archiveProject(detailsProject._id, !detailsProject.archived)} onDuplicate={() => duplicateProject(detailsProject._id)} onUpload={(files: FileList) => uploadFiles(detailsProject._id, files)} onDownload={(f: ProjectOutputFile, preview?: boolean) => downloadFile(detailsProject._id, f, preview)} onDeleteFile={(fileId: string) => deleteFile(detailsProject._id, fileId)} />}{modal === 'project' && <ProjectModal user={user} project={editingProject} onClose={() => { setEditingProject(null); setModal(null); }} onSave={saveProject}/ >}{modal === 'member' && <MemberModal onClose={() => setModal(null)} onSave={saveMember}/ >}{toast && <div className="toast"><Check size={17}/>{toast}</div>}
  </div>;
}

function AuthScreen({ mode, onMode, onSubmit, error }: { mode: 'login'|'register'; onMode: (m:'login'|'register')=>void; onSubmit:(e:React.FormEvent<HTMLFormElement>)=>void; error:string }) { return <div className="auth-page"><div className="auth-visual"><div className="auth-brand"><div className="brand-mark"><ActivityIcon size={20}/></div><span>repo<span className="brand-blue">pulse</span></span></div><div className="auth-visual-copy"><div className="eyebrow"><Sparkles size={14}/> A clearer view of your work</div><h1>Good work happens<br/>when teams are <em>in sync.</em></h1><p>Bring your projects, people, and progress together in one calm, focused workspace.</p><div className="mini-dashboard"><div className="mini-card"><span>Active projects</span><strong>12</strong><div className="mini-bars"><i/><i/><i/><i/><i/><i/></div></div><div className="mini-card mini-progress"><span>Team momentum</span><strong>Looking good <ArrowUpRight size={16}/></strong><div className="progress-track"><i/></div></div></div></div><div className="auth-foot">Made for teams that ship great things <span>✳</span></div></div><div className="auth-form-side"><form className="auth-form" onSubmit={onSubmit}><div className="auth-mobile-brand"><div className="brand-mark"><ActivityIcon size={20}/></div><span>repo<span className="brand-blue">pulse</span></span></div><div className="auth-heading"><h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2><p>{mode === 'login' ? 'Sign in to pick up where your team left off.' : 'Get your team’s project pulse in one place.'}</p></div>{mode === 'register' && <label>Your name<input name="name" placeholder="e.g. Mahesh Vulleru" required minLength={2}/></label>}<label>Work email<input name="email" type="email" placeholder="you@company.com" required autoComplete="email"/></label><label>Password<input name="password" type="password" placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'}/></label>{error && <div className="form-error">{error}</div>}<button className="primary-button auth-submit">{mode === 'login' ? 'Sign in' : 'Create account'}<ArrowRight size={16}/></button><div className="auth-switch">{mode === 'login' ? 'New to RepoPulse?' : 'Already have an account?'} <button type="button" onClick={() => onMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></div><div className="auth-security"><ShieldCheck size={14}/> Your workspace is private and secure</div></form></div></div>; }

function Avatar({ name, size = 'md', color }: { name: string; size?: 'sm'|'md'|'lg'; color?: string }) { return <div className={`avatar avatar-${size}`} style={{ background: color || colors[(name.charCodeAt(0) || 0) % colors.length] }}>{initials(name)}</div>; }
function Status({ status }: { status: ProjectStatus }) { return <span className={`status status-${status.toLowerCase().replaceAll(' ','-')}`}><i/>{status}</span>; }
function SectionTitle({ eyebrow, title, description, action }: { eyebrow:string; title:string; description?:string; action?:React.ReactNode }) { return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>; }
function StatCard({ label, value, icon: Icon, tone, change, note }: any) { return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className={`stat-icon ${tone}`}><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-foot"><span className="stat-change"><ArrowUpRight size={13}/>{change}</span><span>{note}</span></div></div>; }
function Overview({ userName, stats, projects, activities, loading, setPage, onAdd }: { userName:string; stats:DashboardStats; projects:Project[]; activities:Activity[]; loading:boolean; setPage:(p:Page)=>void; onAdd:()=>void }) { const statDefs = [{label:'Total projects',value:stats.totalProjects,icon:FolderKanban,tone:'blue',change:'Live count',note:'across workspace'},{label:'In progress',value:stats.inProgress,icon:ActivityIcon,tone:'violet',change:'Active now',note:'moving forward'},{label:'Completed',value:stats.completed,icon:Check,tone:'green',change:'Shipped',note:'nice work, team'},{label:'Team members',value:stats.teamMembers,icon:Users,tone:'orange',change:'On the team',note:'building together'}]; const chart = [{day:'Mon',value:2},{day:'Tue',value:4},{day:'Wed',value:3},{day:'Thu',value:6},{day:'Fri',value:5},{day:'Sat',value:8},{day:'Sun',value:6}]; return <><SectionTitle eyebrow="MONDAY, LET’S MAKE IT COUNT" title={`Good morning, ${userName.split(' ')[0]} 👋`} description="Here’s the pulse of your workspace today." action={<button className="primary-button" onClick={onAdd}><Plus size={17}/> New project</button>}/><div className="stats-grid">{statDefs.map(s=><StatCard key={s.label} {...s}/>)}</div><div className="dashboard-grid"><section className="panel project-panel"><div className="panel-header"><div><h2>Recent projects</h2><p>A quick look at what’s moving</p></div><button className="text-button" onClick={()=>setPage('All Projects')}>View all <ArrowRight size={15}/></button></div>{loading ? <div className="empty-inline">Loading projects…</div> : projects.length ? <div className="table-wrap"><table><thead><tr><th>PROJECT</th><th>OWNER</th><th>STATUS</th><th>END DATE</th></tr></thead><tbody>{projects.slice(0,5).map(p=><tr key={p._id}><td><div className="project-name-cell"><div className="project-symbol"><Code2 size={16}/></div><div><strong>{p.name}</strong><small><Github size={12}/>{p.githubUrl.replace(/^https?:\/\/(www\.)?github.com\//,'')} · {p.defaultBranch || 'main'}</small></div></div></td><td><div className="owner-cell"><Avatar name={p.creator} size="sm"/><span>{p.creator}</span></div></td><td><Status status={p.status}/></td><td className="date-cell">{date(p.endDate)}</td></tr>)}</tbody></table></div> : <Empty title="No projects yet" detail="Register your first project to get the pulse going." action={<button className="primary-button small-button" onClick={onAdd}><Plus size={15}/> Add a project</button>}/>}</section><section className="panel activity-panel"><div className="panel-header"><div><h2>Recent activity</h2><p>The latest workspace updates</p></div><button className="icon-button" onClick={()=>setPage('Activities')} aria-label="View activities"><MoreHorizontal size={20}/></button></div>{activities.length ? <div className="activity-list compact">{activities.slice(0,5).map(a=><ActivityRow key={a._id} item={a}/>)}</div> : <Empty title="It’s quiet here" detail="New project updates will show up here."/>}<button className="activity-link" onClick={()=>setPage('Activities')}>See all activity <ArrowRight size={14}/></button></section></div><div className="dashboard-grid bottom-grid"><section className="panel chart-panel"><div className="panel-header"><div><h2>Weekly momentum</h2><p>Project updates across the workspace</p></div><button className="select-like">This week <ChevronDown size={14}/></button></div><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} barSize={23}><CartesianGrid vertical={false} stroke="#eef2f7" strokeDasharray="3 4"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill:'#94a3b8',fontSize:11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill:'#94a3b8',fontSize:11 }} width={25}/><Tooltip cursor={{fill:'#f7faff'}} contentStyle={{border:'1px solid #e7edf5',borderRadius:10,fontSize:12}}/><Bar dataKey="value" fill="#4384f5" radius={[6,6,2,2]}/></BarChart></ResponsiveContainer></div></section><section className="panel focus-panel"><div className="panel-header"><div><h2>Workspace focus</h2><p>Projects by current status</p></div><Settings2 size={17} className="muted-icon"/></div><div className="focus-content"><div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{name:'In Progress',value:stats.inProgress || 1},{name:'Completed',value:stats.completed || 1},{name:'Planning',value:Math.max(stats.totalProjects-stats.inProgress-stats.completed,1)}]} innerRadius={42} outerRadius={57} dataKey="value" stroke="none" paddingAngle={4}><Cell fill="#4384f5"/><Cell fill="#28b58c"/><Cell fill="#dbe6f4"/></Pie></PieChart></ResponsiveContainer><div className="donut-center"><strong>{stats.totalProjects}</strong><small>projects</small></div></div><div className="legend"><span><i className="blue-dot"/>In progress <strong>{stats.inProgress}</strong></span><span><i className="green-dot"/>Completed <strong>{stats.completed}</strong></span><span><i className="gray-dot"/>Other <strong>{Math.max(0,stats.totalProjects-stats.inProgress-stats.completed)}</strong></span></div></div><div className="focus-note"><Sparkles size={15}/>Keep the momentum going. Great work, team!</div></section></div></>; }
function Empty({ title, detail, action }: { title:string; detail:string; action?:React.ReactNode }) { return <div className="empty-state"><div className="empty-icon"><FolderKanban size={19}/></div><strong>{title}</strong><p>{detail}</p>{action}</div>; }
function Projects({ projects, search, setSearch, filter, setFilter, onAdd, onDetails, onEdit, onDelete }: any) { return <><SectionTitle eyebrow="YOUR WORKSPACE" title="All projects" description="Everything your team is building, all in one place." action={<button className="primary-button" onClick={onAdd}><Plus size={17}/> New project</button>}/><div className="project-toolbar"><div className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search projects or owners…"/></div><div className="filter-tabs">{['All','Planning','In Progress','Completed','On Hold','Archived'].map(s=><button key={s} className={filter===s?'selected':''} onClick={()=>setFilter(s)}>{s}{s==='All'&&<span>{projects.length}</span>}</button>)}</div></div><section className="panel all-projects-panel">{projects.length ? <div className="table-wrap"><table><thead><tr><th>PROJECT</th><th>OWNER</th><th>STATUS</th><th>START DATE</th><th>END DATE</th><th>REPOSITORY</th><th>BRANCH</th><th>ACTIONS</th></tr></thead><tbody>{projects.map((p:Project)=><tr key={p._id} onClick={()=>onDetails(p)} style={{cursor:'pointer'}}><td><div className="project-name-cell"><div className="project-symbol"><Code2 size={16}/></div><div><strong>{p.name}</strong><small>{p.updatedBy ? `Updated by ${p.updatedBy}` : `Added ${p.createdAt ? date(p.createdAt) : 'recently'}`}</small></div></div></td><td><div className="owner-cell"><Avatar name={p.creator} size="sm"/><span>{p.creator}</span></div></td><td><Status status={p.status}/></td><td className="date-cell">{date(p.startDate)}</td><td className="date-cell">{date(p.endDate)}</td><td onClick={e=>e.stopPropagation()}><a className="repo-link" href={p.githubUrl} target="_blank" rel="noreferrer"><Github size={14}/> Open <ExternalLink size={12}/></a></td><td className="date-cell">{p.defaultBranch || 'main'}</td><td onClick={e=>e.stopPropagation()}><div style={{display:'flex',gap:4}}><button className="icon-button" title={`Edit ${p.name}`} aria-label={`Edit ${p.name}`} onClick={()=>onEdit(p)}><Pencil size={15}/></button><button className="icon-button row-menu" title={`Delete ${p.name}`} aria-label={`Delete ${p.name}`} onClick={()=>onDelete(p._id)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div> : <Empty title={search || filter!=='All' ? 'No matching projects' : 'No projects yet'} detail={search || filter!=='All' ? 'Try changing your search or status filter.' : 'Register a project to start tracking your team’s work.'} action={!search&&filter==='All'?<button className="primary-button small-button" onClick={onAdd}><Plus size={15}/> Add a project</button>:null}/>}</section><div className="table-footer">Showing <strong>{projects.length}</strong> {projects.length===1?'project':'projects'} <span>•</span> Synced live</div></>; }
function Team({ members, currentId, isAdmin, onAdd, onDelete }: any) { return <><SectionTitle eyebrow="THE PEOPLE BEHIND THE WORK" title="Team members" description="Meet the people building together in your workspace." action={isAdmin?<button className="primary-button" onClick={onAdd}><Plus size={17}/> Add member</button>:null}/><div className="team-summary"><div className="team-summary-left"><div className="stacked-avatars">{members.slice(0,5).map((m:TeamMember,i:number)=><Avatar key={m._id} name={m.name} size="sm" color={colors[i%colors.length]}/>)}</div><strong>{members.length} {members.length===1?'person':'people'}</strong><span>in your workspace</span></div><span className="live-pill"><i/> Team is growing</span></div>{members.length ? <div className="members-grid">{members.map((m:TeamMember,i:number)=><article className="member-card" key={m._id}><div className="member-card-top"><Avatar name={m.name} size="lg" color={colors[i%colors.length]}/>{m._id===currentId && <span className="you-badge">You</span>}<button className="icon-button member-menu" aria-label={`Remove ${m.name}`} disabled={!isAdmin||m._id===currentId} onClick={()=>onDelete(m._id)}><MoreHorizontal size={19}/></button></div><h3>{m.name}</h3><p>{m.email}</p><div className="member-card-foot"><span className={`role-pill ${m.role==='Admin'?'role-admin':''}`}>{m.role==='Admin'&&<ShieldCheck size={13}/ >}{m.role}</span><span className="member-since">Workspace member</span></div></article>)}</div> : <section className="panel"><Empty title="Your team starts here" detail="Add the people you work with to your workspace." action={isAdmin?<button className="primary-button small-button" onClick={onAdd}><Plus size={15}/> Add a member</button>:null}/></section>}{!isAdmin&&<p className="permission-note"><ShieldCheck size={14}/> Only workspace admins can add or remove team members.</p>}</>; }
function ActivityRow({ item }: { item:Activity }) { const ago = (v:string) => { const mins=Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/60000)); return mins<1?'Just now':mins<60?`${mins}m ago`:mins<1440?`${Math.floor(mins/60)}h ago`:date(v); }; return <div className="activity-row"><div className={`activity-bullet ${item.type||'project'}`}>{item.type==='member'?<Users size={14}/>:<Code2 size={14}/>}</div><div className="activity-copy"><p><strong>{item.actor}</strong> {item.text}</p><small>{ago(item.createdAt)}</small></div></div>; }
function Activities({ activities }: { activities:Activity[] }) { const grouped = activities.reduce((acc:Record<string,Activity[]>,a)=>{ const d=new Date(a.createdAt).toDateString()===new Date().toDateString()?'Today':new Date(a.createdAt).toDateString()===new Date(Date.now()-86400000).toDateString()?'Yesterday':'Earlier'; (acc[d] ||= []).push(a); return acc; },{}); return <><SectionTitle eyebrow="WORKSPACE TIMELINE" title="Activities" description="A running history of what’s happening across your workspace."/><section className="panel timeline-panel">{activities.length ? Object.entries(grouped).map(([day,list])=><div className="timeline-group" key={day}><div className="timeline-label">{day}</div><div className="activity-list">{list.map(a=><ActivityRow key={a._id} item={a}/>)}</div></div>) : <Empty title="No activity just yet" detail="Project and team updates will appear here as they happen."/>}</section></>; }
function Reports({ report, projects, onExport }: { report:any; projects:Project[]; onExport:()=>void }) { const statusData = ['Planning','In Progress','Completed','On Hold'].map(status=>({status,count:projects.filter(p=>p.status===status).length,color:statusColors[status as ProjectStatus]})); const byMonth = Array.from({length:6},(_,i)=>{ const d=new Date(); d.setMonth(d.getMonth()-5+i); const count=projects.filter(p=>new Date(p.createdAt||p.startDate).getMonth()===d.getMonth()&&new Date(p.createdAt||p.startDate).getFullYear()===d.getFullYear()).length; return {month:d.toLocaleDateString('en-US',{month:'short'}),count}; }); return <><SectionTitle eyebrow="THE BIG PICTURE" title="Reports" description="See how your projects are progressing and share the latest snapshot." action={<button className="secondary-button" onClick={onExport}><Download size={16}/> Export CSV</button>}/><div className="report-stat-row"><div className="report-stat"><span>Total registered</span><strong>{report?.total ?? projects.length}</strong><small>projects in workspace</small></div><div className="report-stat"><span>In progress</span><strong>{statusData.find(s=>s.status==='In Progress')?.count}</strong><small>currently active</small></div><div className="report-stat"><span>Completed</span><strong>{statusData.find(s=>s.status==='Completed')?.count}</strong><small>successfully shipped</small></div><div className="report-stat"><span>Planning / on hold</span><strong>{(statusData[0]?.count||0)+(statusData[3]?.count||0)}</strong><small>queued or paused</small></div></div><div className="dashboard-grid report-grid"><section className="panel chart-panel"><div className="panel-header"><div><h2>Project registrations</h2><p>Projects created over the last six months</p></div><span className="report-legend"><i/>Projects</span></div><div className="chart-area report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={byMonth} barSize={29}><CartesianGrid vertical={false} stroke="#eef2f7" strokeDasharray="3 4"/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill:'#94a3b8',fontSize:11 }}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill:'#94a3b8',fontSize:11 }} width={25}/><Tooltip contentStyle={{border:'1px solid #e7edf5',borderRadius:10,fontSize:12}}/><Bar dataKey="count" name="Projects" fill="#4384f5" radius={[6,6,2,2]}/></BarChart></ResponsiveContainer></div></section><section className="panel report-status-panel"><div className="panel-header"><div><h2>Status breakdown</h2><p>Where projects stand today</p></div></div><div className="status-bars">{statusData.map(s=><div className="status-bar-row" key={s.status}><div><span><i style={{background:s.color}}/>{s.status}</span><strong>{s.count}</strong></div><div className="status-track"><i style={{background:s.color,width:`${projects.length?Math.max(3,(s.count/projects.length)*100):0}%`}}/></div></div>)}</div></section></div></>; }
function ProjectDetailsModal({ project, onClose, onEdit, onArchive, onDuplicate, onUpload, onDownload, onDeleteFile }: { project: Project; onClose: () => void; onEdit: () => void; onArchive: () => void; onDuplicate: () => void; onUpload: (files: FileList) => Promise<void>; onDownload: (f: ProjectOutputFile, preview?: boolean) => void; onDeleteFile: (fileId: string) => void; }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setErr(''); setUploading(true);
    try { await onUpload(e.target.files); } catch (error) { setErr((error as Error).message); } finally { setUploading(false); e.target.value = ''; }
  };
  const files = project.outputFiles || [];
  return <Modal title={project.name} subtitle={`Owner: ${project.creator} · Branch: ${project.defaultBranch || 'main'}`} onClose={onClose}>
    <div style={{display:'flex',flexDirection:'column',gap:12}}>
      <div style={{display:'flex',flexWrap:'wrap',gap:12,justifyContent:'space-between',alignItems:'center'}}>
        <Status status={project.status}/>
        <span style={{fontSize:12,color:'#64748b'}}>{date(project.startDate)} → {date(project.endDate)}</span>
        <a className="repo-link" href={project.githubUrl} target="_blank" rel="noreferrer"><Github size={14}/> Repository <ExternalLink size={12}/></a>
      </div>
      {project.updatedBy && <div style={{fontSize:12,color:'#64748b'}}>Last updated by <strong>{project.updatedBy}</strong></div>}
      <div style={{borderTop:'1px solid #eef2f7',paddingTop:12}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
          <strong style={{fontSize:13}}>Output Files ({files.length})</strong>
          <label className="secondary-button" style={{cursor:'pointer',margin:0,padding:'6px 10px',fontSize:12,display:'inline-flex',alignItems:'center',gap:6}}>
            <Upload size={14}/> {uploading ? 'Uploading…' : 'Upload files'}
            <input type="file" multiple hidden onChange={handleFiles} disabled={uploading} accept=".zip,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.json,.png,.jpg,.jpeg,.webp"/>
          </label>
        </div>
        {err && <div className="form-error">{err}</div>}
        {files.length ? files.map(f => (
          <div key={f._id} style={{display:'flex',alignItems:'center',gap:8,padding:'8px 0',borderBottom:'1px solid #f1f5f9'}}>
            <FileText size={16} color="#3679ed"/>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:13,fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{f.originalName}</div>
              <div style={{fontSize:11,color:'#64748b'}}>{formatBytes(f.size)} · {date(f.uploadedAt)} · {f.uploadedBy}</div>
            </div>
            {canPreview(f.mimeType) && <button className="icon-button" title="Preview" onClick={()=>onDownload(f,true)}><ExternalLink size={14}/></button>}
            <button className="icon-button" title="Download" onClick={()=>onDownload(f,false)}><Download size={14}/></button>
            <button className="icon-button" title="Delete" onClick={()=>onDeleteFile(f._id)}><Trash2 size={14}/></button>
          </div>
        )) : <p style={{fontSize:12,color:'#94a3b8'}}>No output files uploaded yet.</p>}
      </div>
      <div className="modal-actions" style={{flexWrap:'wrap',gap:8}}>
        <button type="button" className="secondary-button" onClick={onDuplicate}>Duplicate</button>
        <button type="button" className="secondary-button" onClick={onArchive}>{project.archived ? 'Restore' : 'Archive'}</button>
        <button type="button" className="secondary-button" onClick={onClose}>Close</button>
        <button type="button" className="primary-button" onClick={onEdit}><Pencil size={15}/> Edit project</button>
      </div>
    </div>
  </Modal>;
}
function ProjectModal({ user,project,onClose,onSave }: any) {
  const initialBranch = project?.defaultBranch || 'main';
  const isPreset = initialBranch === 'main' || initialBranch === 'master';
  const [branchChoice, setBranchChoice] = useState(isPreset ? initialBranch : 'Other');
  const [customBranch, setCustomBranch] = useState(isPreset ? '' : initialBranch);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();setError('');setBusy(true);const f=new FormData(e.currentTarget);
    const defaultBranch = branchChoice === 'Other' ? customBranch.trim() : branchChoice;
    if (!defaultBranch || !/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(defaultBranch) || defaultBranch.includes('..')) {
      setError('Enter a valid branch name (e.g. develop, staging).');
      setBusy(false);
      return;
    }
    try{await onSave({name:f.get('name'),creator:f.get('creator'),githubUrl:f.get('githubUrl'),defaultBranch,startDate:f.get('startDate'),endDate:f.get('endDate'),status:f.get('status')}, selectedFiles);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  return <Modal title={project ? 'Edit project' : 'Register a project'} subtitle={project ? 'Changes sync live for everyone in the workspace.' : 'Add a project to your workspace and keep everyone in sync.'} onClose={onClose}><form onSubmit={submit} className="modal-form"><label>Project name<input name="name" defaultValue={project?.name || ''} placeholder="e.g. Customer portal" required minLength={2}/></label><label>GitHub repository URL<div className="input-with-icon"><Github size={16}/><input name="githubUrl" type="url" defaultValue={project?.githubUrl || ''} placeholder="https://github.com/org/repository" required/></div></label><label>Default Branch<select value={branchChoice} onChange={e=>setBranchChoice(e.target.value)}><option value="main">main</option><option value="master">master</option><option value="Other">Other</option></select></label>{branchChoice==='Other'&&<label>Custom branch name<input value={customBranch} onChange={e=>setCustomBranch(e.target.value)} placeholder="e.g. develop, staging" required/></label>}<div className="form-row"><label>Project creator<input name="creator" defaultValue={project?.creator || user.name} placeholder="Full name" required/></label><label>Status<select name="status" defaultValue={project?.status || 'Planning'}><option>Planning</option><option>In Progress</option><option>Completed</option><option>On Hold</option></select></label></div><div className="form-row"><label>Start date<input name="startDate" type="date" required defaultValue={project?.startDate ? String(project.startDate).slice(0,10) : new Date().toISOString().slice(0,10)}/></label><label>End date<input name="endDate" type="date" required defaultValue={project?.endDate ? String(project.endDate).slice(0,10) : ''}/></label></div><label>Output Files (optional)<input type="file" multiple accept=".zip,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.json,.png,.jpg,.jpeg,.webp" onChange={e=>setSelectedFiles(Array.from(e.target.files || []))}/>{selectedFiles.length>0&&<small style={{color:'#64748b'}}>{selectedFiles.length} file{selectedFiles.length===1?'':'s'} selected</small>}</label>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy}>{busy?'Saving…':<><Plus size={16}/> {project ? 'Save changes' : 'Register project'}</>}</button></div></form></Modal>;
}
function MemberModal({ onClose,onSave }: any) { const [error,setError]=useState('');const [busy,setBusy]=useState(false);const submit=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();setError('');setBusy(true);const f=new FormData(e.currentTarget);try{await onSave({name:f.get('name'),email:f.get('email'),password:f.get('password'),role:f.get('role')});}catch(e){setError((e as Error).message);}finally{setBusy(false);}};return <Modal title="Add a team member" subtitle="Invite someone to join your RepoPulse workspace." onClose={onClose}><form onSubmit={submit} className="modal-form"><label>Full name<input name="name" placeholder="e.g. Alex Morgan" required minLength={2}/></label><label>Work email<input name="email" type="email" placeholder="alex@company.com" required/></label><label>Temporary password<input name="password" type="password" minLength={8} placeholder="At least 8 characters" required/></label><label>Workspace role<select name="role"><option>Member</option><option>Admin</option></select></label><p className="modal-hint"><ShieldCheck size={14}/> They can sign in with this email and password.</p>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy}>{busy?'Adding…':<><Plus size={16}/> Add member</>}</button></div></form></Modal>; }
function TasksPage({ projects, tasks, milestones, onRequest, onRefresh, showToast }: { projects: Project[]; tasks: TaskItem[]; milestones: MilestoneItem[]; onRequest: any; onRefresh: () => Promise<void>; showToast: (m: string) => void }) {
  const [projectId, setProjectId] = useState(projects[0]?._id || '');
  const [taskTitle, setTaskTitle] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msDue, setMsDue] = useState(new Date().toISOString().slice(0, 10));
  useEffect(() => { if (!projectId && projects[0]?._id) setProjectId(projects[0]._id); }, [projects, projectId]);
  const addTask = async (e: React.FormEvent) => { e.preventDefault(); if (!projectId || !taskTitle.trim()) return; try { await onRequest('/tasks', { method: 'POST', body: JSON.stringify({ projectId, title: taskTitle.trim() }) }); setTaskTitle(''); showToast('Task added.'); await onRefresh(); } catch (err) { showToast((err as Error).message); } };
  const cycleTask = async (t: TaskItem) => { const next: TaskStatus = t.status === 'Pending' ? 'In Progress' : t.status === 'In Progress' ? 'Completed' : 'Pending'; await onRequest(`/tasks/${t._id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }); await onRefresh(); };
  const addMs = async (e: React.FormEvent) => { e.preventDefault(); if (!projectId || !msTitle.trim()) return; try { await onRequest('/milestones', { method: 'POST', body: JSON.stringify({ projectId, title: msTitle.trim(), dueDate: msDue }) }); setMsTitle(''); showToast('Milestone added.'); await onRefresh(); } catch (err) { showToast((err as Error).message); } };
  const toggleMs = async (m: MilestoneItem) => { await onRequest(`/milestones/${m._id}`, { method: 'PATCH', body: JSON.stringify({ completed: !m.completed }) }); await onRefresh(); };
  return <><SectionTitle eyebrow="EXECUTION" title="Tasks & Milestones" description="Track development tasks and milestones across your projects."/>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-header"><div><h2>Tasks ({tasks.length})</h2><p>Click status to cycle Pending → In Progress → Completed</p></div></div>
        <form onSubmit={addTask} style={{display:'flex',gap:8,marginBottom:12}}><select value={projectId} onChange={e=>setProjectId(e.target.value)} style={{maxWidth:160}}>{projects.map(p=><option key={p._id} value={p._id}>{p.name}</option>)}</select><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="New task title…" style={{flex:1}}/><button className="primary-button small-button" type="submit"><Plus size={14}/> Add</button></form>
        {tasks.length ? tasks.map(t=><div key={t._id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:'1px solid #f1f5f9'}}><div><strong style={{fontSize:13}}>{t.title}</strong><div style={{fontSize:11,color:'#64748b'}}>{projects.find(p=>p._id===t.projectId)?.name || 'Project'}</div></div><div style={{display:'flex',gap:6,alignItems:'center'}}><button className="secondary-button" style={{padding:'4px 8px',fontSize:11}} onClick={()=>cycleTask(t)}>{t.status}</button><button className="icon-button" onClick={async()=>{await onRequest(`/tasks/${t._id}`,{method:'DELETE'});await onRefresh();}}><Trash2 size={14}/></button></div></div>) : <Empty title="No tasks yet" detail="Add a task above to start tracking progress."/>}
      </section>
      <section className="panel"><div className="panel-header"><div><h2>Milestones ({milestones.length})</h2><p>Key delivery checkpoints</p></div></div>
        <form onSubmit={addMs} style={{display:'flex',gap:8,marginBottom:12}}><input value={msTitle} onChange={e=>setMsTitle(e.target.value)} placeholder="Milestone title…" style={{flex:1}}/><input type="date" value={msDue} onChange={e=>setMsDue(e.target.value)}/><button className="primary-button small-button" type="submit"><Plus size={14}/> Add</button></form>
        {milestones.length ? milestones.map(m=><div key={m._id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:'1px solid #f1f5f9'}}><div><strong style={{fontSize:13,textDecoration:m.completed?'line-through':'none'}}>{m.title}</strong><div style={{fontSize:11,color:'#64748b'}}>{date(m.dueDate)}</div></div><button className="secondary-button" style={{padding:'4px 8px',fontSize:11}} onClick={()=>toggleMs(m)}>{m.completed?'Completed':'Mark done'}</button></div>) : <Empty title="No milestones yet" detail="Add a milestone to track delivery dates."/>}
      </section>
    </div>
  </>;
}
function CalendarPage({ projects }: { projects: Project[] }) {
  const sorted = [...projects].sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime());
  const now = Date.now();
  return <><SectionTitle eyebrow="DEADLINES" title="Calendar" description="Upcoming and overdue project deadlines."/>
    <section className="panel">{sorted.length ? sorted.map(p => {
      const days = Math.ceil((new Date(p.endDate).getTime() - now) / 86400000);
      const label = p.status === 'Completed' ? 'Completed' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `${days}d remaining`;
      return <div key={p._id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:'1px solid #f1f5f9'}}><div><strong style={{fontSize:13}}>{p.name}</strong><div style={{fontSize:11,color:'#64748b'}}>{p.creator} · Due {date(p.endDate)}</div></div><span style={{fontSize:12,fontWeight:600,color:days<0&&p.status!=='Completed'?'#dc2626':'#2563EB'}}>{label}</span></div>;
    }) : <Empty title="No deadlines yet" detail="Projects with target dates will appear here."/>}</section>
  </>;
}
function NotificationsPage({ notifications, onRequest, onRefresh }: { notifications: NotificationItem[]; onRequest: any; onRefresh: () => Promise<void> }) {
  return <><SectionTitle eyebrow="UPDATES" title="Notifications" description="Latest workspace alerts, uploads, and mentions." action={<button className="secondary-button" onClick={async()=>{await onRequest('/notifications/read-all',{method:'POST'});await onRefresh();}}>Mark all read</button>}/>
    <section className="panel">{notifications.length ? notifications.map(n => <div key={n._id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'12px 0',borderBottom:'1px solid #f1f5f9',opacity:n.read?0.6:1}}><div><strong style={{fontSize:13}}>{n.title}</strong><div style={{fontSize:12,color:'#64748b'}}>{n.message}</div><small style={{fontSize:11,color:'#94a3b8'}}>{date(n.createdAt)}</small></div>{!n.read && <button className="secondary-button" style={{padding:'4px 8px',fontSize:11}} onClick={async()=>{await onRequest(`/notifications/${n._id}/read`,{method:'PATCH'});await onRefresh();}}>Mark read</button>}</div>) : <Empty title="All caught up" detail="New alerts will appear here."/>}</section>
  </>;
}
function SettingsPage({ user, stats, onRequest, onUserUpdate, onSignOut, showToast }: { user: User; stats: DashboardStats; onRequest: any; onUserUpdate: (u: User) => void; onSignOut: () => void; showToast: (m: string) => void }) {
  const [name, setName] = useState(user.name);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [pwErr, setPwErr] = useState('');
  const [status, setStatus] = useState<{ api: string; mongodb: string; appwrite: string; github: string } | null>(null);
  const [wsName, setWsName] = useState(() => localStorage.getItem('rp_ws_name') || 'Engineering');
  const [wsDesc, setWsDesc] = useState(() => localStorage.getItem('rp_ws_desc') || 'Shared team project & GitHub repository workspace.');
  const [theme, setTheme] = useState(() => localStorage.getItem('rp_theme') || 'light');

  useEffect(() => {
    let active = true;
    onRequest('/settings/status')
      .then((d: any) => { if (active) setStatus(d); })
      .catch(() => { if (active) setStatus({ api: 'disconnected', mongodb: 'disconnected', appwrite: 'not_configured', github: 'not_configured' }); });
    return () => { active = false; };
  }, [onRequest]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault(); setProfileErr(''); setSavingProfile(true);
    try {
      const d = await onRequest('/auth/me', { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) });
      onUserUpdate(d.user); setEditingProfile(false); showToast('Profile updated.');
    } catch (err) { setProfileErr((err as Error).message); } finally { setSavingProfile(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault(); setPwErr(''); setSavingPw(true);
    try {
      await onRequest('/auth/me', { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) });
      setCurrentPassword(''); setNewPassword(''); showToast('Password updated.');
    } catch (err) { setPwErr((err as Error).message); } finally { setSavingPw(false); }
  };

  const saveWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('rp_ws_name', wsName.trim() || 'Engineering');
    localStorage.setItem('rp_ws_desc', wsDesc.trim());
    showToast('Workspace preferences saved.');
  };

  const saveAppearance = (next: string) => {
    setTheme(next);
    localStorage.setItem('rp_theme', next);
    showToast(`Theme preference set to ${next}.`);
  };

  const badge = (state: string) => {
    const ok = state === 'connected' || state === 'configured';
    const label = state === 'connected' ? 'Connected' : state === 'configured' ? 'Configured' : state === 'disconnected' ? 'Disconnected' : 'Not Configured';
    return <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: ok ? '#e0f4e9' : '#f1f5f9', color: ok ? '#14805e' : '#64748b' }}>{label}</span>;
  };

  const overviewCards = [
    { label: 'Current Role', value: user.role, icon: ShieldCheck, tone: 'blue' },
    { label: 'Active Projects', value: stats.totalProjects, icon: FolderKanban, tone: 'violet' },
    { label: 'Overdue Projects', value: stats.overdue ?? 0, icon: Clock3, tone: 'orange' },
    { label: 'Created Today', value: stats.createdToday ?? 0, icon: CalendarDays, tone: 'green' },
    { label: 'Created This Month', value: stats.createdThisMonth ?? 0, icon: BarChart3, tone: 'blue' },
    { label: 'Team Members', value: stats.teamMembers, icon: Users, tone: 'violet' },
  ];

  return <>
    <SectionTitle eyebrow="CONFIGURATION" title="Settings" description="Manage your profile, workspace, integrations, and security preferences." />

    <div className="stats-grid" style={{ marginBottom: 20 }}>
      {overviewCards.map(c => (
        <div className="stat-card" key={c.label}>
          <div className="stat-top"><span>{c.label}</span><div className={`stat-icon ${c.tone}`}><c.icon size={17}/></div></div>
          <div className="stat-value" style={{ fontSize: 22 }}>{c.value}</div>
        </div>
      ))}
    </div>

    <div className="dashboard-grid" style={{ marginBottom: 20 }}>
      <section className="panel">
        <div className="panel-header">
          <div><h2>Profile Settings</h2><p>Your account information</p></div>
          {!editingProfile && <button className="secondary-button" onClick={() => { setName(user.name); setEditingProfile(true); }}><Pencil size={14}/> Edit</button>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          <Avatar name={user.name} size="lg" />
          <div>
            <strong style={{ fontSize: 15, display: 'block' }}>{user.name}</strong>
            <span style={{ fontSize: 13, color: '#64748b' }}>{user.email}</span>
            <div style={{ marginTop: 4 }}><span className={`role-pill ${user.role === 'Admin' ? 'role-admin' : ''}`}>{user.role}</span></div>
          </div>
        </div>
        {editingProfile && (
          <form onSubmit={saveProfile} className="modal-form" style={{ padding: 0 }}>
            <label>Full name<input value={name} onChange={e => setName(e.target.value)} required minLength={2}/></label>
            <label>Email<input value={user.email} disabled style={{ opacity: 0.7 }}/></label>
            {profileErr && <div className="form-error">{profileErr}</div>}
            <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
              <button className="primary-button small-button" disabled={savingProfile}>{savingProfile ? 'Saving…' : 'Save changes'}</button>
              <button type="button" className="secondary-button" onClick={() => { setEditingProfile(false); setProfileErr(''); }}>Cancel</button>
            </div>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div><h2>Workspace Settings</h2><p>{user.role === 'Admin' ? 'Edit workspace details' : 'View workspace information'}</p></div>
          <span style={{ fontSize: 12, color: '#64748b' }}>{stats.teamMembers} members</span>
        </div>
        <form onSubmit={saveWorkspace} className="modal-form" style={{ padding: 0 }}>
          <label>Workspace name<input value={wsName} onChange={e => setWsName(e.target.value)} disabled={user.role !== 'Admin'}/></label>
          <label>Description<input value={wsDesc} onChange={e => setWsDesc(e.target.value)} disabled={user.role !== 'Admin'}/></label>
          {user.role === 'Admin' && <div className="modal-actions" style={{ justifyContent: 'flex-start' }}><button className="primary-button small-button" type="submit">Save workspace</button></div>}
        </form>
      </section>
    </div>

    <section className="panel" style={{ marginBottom: 20 }}>
      <div className="panel-header"><div><h2>Integrations</h2><p>Live connection status from the RepoPulse server (secrets are never exposed)</p></div></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        {[
          { name: 'API Server', desc: 'Express + Socket.IO backend', state: status?.api || 'disconnected', icon: ActivityIcon },
          { name: 'MongoDB Atlas', desc: 'Primary database connection', state: status?.mongodb || 'disconnected', icon: Settings2 },
          { name: 'Appwrite Storage', desc: 'Private output file bucket', state: status?.appwrite || 'not_configured', icon: Upload },
          { name: 'GitHub', desc: 'Optional private repo token', state: status?.github || 'not_configured', icon: Github },
        ].map(item => (
          <div key={item.name} style={{ border: '1px solid #e5eaf1', borderRadius: 10, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><item.icon size={16} color="#2563EB"/><strong style={{ fontSize: 13 }}>{item.name}</strong></div>
              {status ? badge(item.state) : <span style={{ fontSize: 11, color: '#94a3b8' }}>Checking…</span>}
            </div>
            <span style={{ fontSize: 12, color: '#64748b' }}>{item.desc}</span>
          </div>
        ))}
      </div>
    </section>

    <div className="dashboard-grid">
      <section className="panel">
        <div className="panel-header"><div><h2>Security Settings</h2><p>Update your password or end your session</p></div></div>
        <form onSubmit={changePassword} className="modal-form" style={{ padding: 0 }}>
          <label>Current password<input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required/></label>
          <label>New password (8+ characters)<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} required/></label>
          {pwErr && <div className="form-error">{pwErr}</div>}
          <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
            <button className="primary-button small-button" disabled={savingPw}>{savingPw ? 'Updating…' : 'Update password'}</button>
            <button type="button" className="secondary-button" onClick={onSignOut}><LogOut size={14}/> Sign out</button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header"><div><h2>Appearance</h2><p>Choose your interface preference</p></div></div>
        <div style={{ display: 'flex', gap: 10 }}>
          {['light', 'dark'].map(t => (
            <button key={t} type="button" onClick={() => saveAppearance(t)} className={theme === t ? 'primary-button small-button' : 'secondary-button'} style={{ textTransform: 'capitalize' }}>
              {t} mode
            </button>
          ))}
        </div>
        <p style={{ fontSize: 12, color: '#64748b', marginTop: 12 }}>Active session: JWT authenticated · Role: <strong>{user.role}</strong></p>
      </section>
    </div>
  </>;
}
function Modal({ title,subtitle,onClose,children }: any) { useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f);},[onClose]);return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className="modal"><div className="modal-header"><div><div className="modal-kicker"><Sparkles size={13}/> WORKSPACE</div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close modal"><X size={19}/></button></div>{children}</section></div>; }

export default App;
