import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  Activity,
  DashboardStats,
  Project,
  ProjectStatus,
  TeamMember,
} from '@repopulse/shared';

const API = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api';
type Page = 'Overview' | 'Projects' | 'Team' | 'Activity' | 'Reports';
const blue = '#3978ed';
const statuses: ('All' | ProjectStatus)[] = [
  'All',
  'Planning',
  'In Progress',
  'Completed',
  'On Hold',
];
const projectStatuses: ProjectStatus[] = [
  'Planning',
  'In Progress',
  'Completed',
  'On Hold',
];

const emptyProjectForm = () => {
  const today = new Date().toISOString().slice(0, 10);
  return {
    name: '',
    creator: '',
    githubUrl: 'https://github.com/',
    startDate: today,
    endDate: today,
    status: 'Planning' as ProjectStatus,
  };
};

export default function App() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<TeamMember | null>(null);
  const [page, setPage] = useState<Page>('Overview');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<DashboardStats>({
    totalProjects: 0,
    inProgress: 0,
    completed: 0,
    teamMembers: 0,
  });
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [filter, setFilter] = useState('All');

  // Project modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectForm, setProjectForm] = useState(emptyProjectForm());
  const [saving, setSaving] = useState(false);

  // Team modal state
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberForm, setMemberForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Member' as 'Admin' | 'Member',
  });

  const call = async (path: string, options: RequestInit = {}) => {
    const r = await fetch(API + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.message || 'Request failed');
    }
    return r.status === 204 ? null : r.json();
  };

  const refresh = async () => {
    try {
      const [d, p, m, a] = await Promise.all([
        call('/dashboard'),
        call('/projects'),
        call('/team'),
        call('/activities'),
      ]);
      setStats(d.stats);
      setProjects(Array.isArray(p) ? p : p.items || []);
      setMembers(m);
      setActivities(Array.isArray(a) ? a : a.items || []);
    } catch (e) {
      Alert.alert('Could not load workspace', (e as Error).message);
    }
  };

  useEffect(() => {
    if (token) refresh();
  }, [token]);

  const authenticate = async () => {
    setBusy(true);
    setError('');
    try {
      const d = await call('/auth/' + mode, {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      setToken(d.token);
      setUser(d.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openNewProject = () => {
    setEditingProject(null);
    setProjectForm({
      ...emptyProjectForm(),
      creator: user?.name || '',
    });
    setProjectModalOpen(true);
  };

  const openEditProject = (p: Project) => {
    setEditingProject(p);
    setProjectForm({
      name: p.name,
      creator: p.creator,
      githubUrl: p.githubUrl,
      startDate: p.startDate ? String(p.startDate).slice(0, 10) : '',
      endDate: p.endDate ? String(p.endDate).slice(0, 10) : '',
      status: p.status,
    });
    setProjectModalOpen(true);
  };

  const saveProject = async () => {
    setSaving(true);
    try {
      if (editingProject) {
        await call(`/projects/${editingProject._id}`, {
          method: 'PATCH',
          body: JSON.stringify(projectForm),
        });
      } else {
        await call('/projects', {
          method: 'POST',
          body: JSON.stringify(projectForm),
        });
      }
      setProjectModalOpen(false);
      await refresh();
    } catch (e) {
      Alert.alert('Could not save project', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProject = (p: Project) => {
    Alert.alert('Delete project', `Remove "${p.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await call(`/projects/${p._id}`, { method: 'DELETE' });
            setProjectModalOpen(false);
            await refresh();
          } catch (e) {
            Alert.alert('Could not delete project', (e as Error).message);
          }
        },
      },
    ]);
  };

  const addMember = async () => {
    setSaving(true);
    try {
      await call('/team', {
        method: 'POST',
        body: JSON.stringify(memberForm),
      });
      setMemberModalOpen(false);
      setMemberForm({ name: '', email: '', password: '', role: 'Member' });
      await refresh();
    } catch (e) {
      Alert.alert('Could not add member', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const manageMember = (m: TeamMember) => {
    if (user?.role !== 'Admin') return;
    const isSelf = m._id === user._id;
    const nextRole = m.role === 'Admin' ? 'Member' : 'Admin';
    const actions: any[] = [{ text: 'Cancel', style: 'cancel' }];
    if (!isSelf) {
      actions.push({
        text: `Make ${nextRole}`,
        onPress: async () => {
          try {
            await call(`/team/${m._id}`, {
              method: 'PATCH',
              body: JSON.stringify({ role: nextRole }),
            });
            await refresh();
          } catch (e) {
            Alert.alert('Update failed', (e as Error).message);
          }
        },
      });
      actions.push({
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await call(`/team/${m._id}`, { method: 'DELETE' });
            await refresh();
          } catch (e) {
            Alert.alert('Remove failed', (e as Error).message);
          }
        },
      });
    }
    Alert.alert(m.name, `${m.email} · ${m.role}`, actions);
  };

  const nav: { name: Page; icon: keyof typeof Ionicons.glyphMap }[] = [
    { name: 'Overview', icon: 'grid-outline' },
    { name: 'Projects', icon: 'folder-outline' },
    { name: 'Team', icon: 'people-outline' },
    { name: 'Activity', icon: 'pulse-outline' },
    { name: 'Reports', icon: 'bar-chart-outline' },
  ];

  if (!token || !user)
    return (
      <SafeAreaView style={s.auth}>
        <StatusBar barStyle="dark-content" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={s.authInner}
        >
          <View style={s.logo}>
            <View style={s.logoIcon}>
              <Ionicons name="pulse" size={20} color="white" />
            </View>
            <Text style={s.logoText}>
              repo<Text style={{ color: blue }}>pulse</Text>
            </Text>
          </View>
          <Text style={s.welcome}>
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </Text>
          <Text style={s.sub}>
            {mode === 'login'
              ? 'Sign in to pick up where your team left off.'
              : 'Get your team’s project pulse in one place.'}
          </Text>
          {mode === 'register' && (
            <TextInput
              style={s.input}
              placeholder="Your name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          )}
          <TextInput
            style={s.input}
            placeholder="Work email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextInput
            style={s.input}
            placeholder="Password (8+ characters)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Text style={s.error}>{error}</Text>
          <TouchableOpacity
            style={s.primary}
            onPress={authenticate}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={s.primaryText}>
                {mode === 'login' ? 'Sign in' : 'Create account'}  →
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMode(mode === 'login' ? 'register' : 'login')}
          >
            <Text style={s.switch}>
              {mode === 'login'
                ? 'New to RepoPulse? Create an account'
                : 'Already have an account? Sign in'}
            </Text>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );

  const filtered = projects.filter(
    (p) => filter === 'All' || p.status === filter
  );
  const isAdmin = user.role === 'Admin';

  return (
    <SafeAreaView style={s.app}>
      <StatusBar barStyle="dark-content" />
      <View style={s.header}>
        <View style={s.logo}>
          <View style={s.logoIcon}>
            <Ionicons name="pulse" size={18} color="white" />
          </View>
          <Text style={s.logoText}>
            repo<Text style={{ color: blue }}>pulse</Text>
          </Text>
        </View>
        <TouchableOpacity
          onPress={() =>
            Alert.alert('Account', `${user.name} · ${user.role}`, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Sign out',
                style: 'destructive',
                onPress: () => {
                  setToken('');
                  setUser(null);
                },
              },
            ])
          }
        >
          <Text style={s.userInitial}>
            {user.name
              .split(' ')
              .map((x) => x[0])
              .join('')
              .slice(0, 2)}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.content}>
        {page === 'Overview' ? (
          <>
            <Text style={s.eyebrow}>YOUR WORKSPACE</Text>
            <Text style={s.title}>
              Good morning, {user.name.split(' ')[0]} 👋
            </Text>
            <Text style={s.sub}>
              Here’s the pulse of your workspace today.
            </Text>
            <View style={s.cards}>
              {[
                ['Total projects', stats.totalProjects, 'folder-outline'],
                ['In progress', stats.inProgress, 'pulse-outline'],
                ['Completed', stats.completed, 'checkmark-circle-outline'],
                ['Team members', stats.teamMembers, 'people-outline'],
              ].map((x: any) => (
                <View style={s.stat} key={x[0]}>
                  <Ionicons name={x[2]} size={18} color={blue} />
                  <Text style={s.statLabel}>{x[0]}</Text>
                  <Text style={s.statValue}>{x[1]}</Text>
                </View>
              ))}
            </View>
            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Recent projects</Text>
              <TouchableOpacity onPress={() => setPage('Projects')}>
                <Text style={s.link}>See all</Text>
              </TouchableOpacity>
            </View>
            {projects.slice(0, 5).map((p) => (
              <ProjectRow
                key={p._id}
                p={p}
                onPress={() => openEditProject(p)}
              />
            ))}
            {projects.length === 0 && (
              <Empty
                title="No projects yet"
                detail="Tap Projects to register your first project."
              />
            )}
            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Recent activity</Text>
              <TouchableOpacity onPress={() => setPage('Activity')}>
                <Text style={s.link}>See all</Text>
              </TouchableOpacity>
            </View>
            {activities.slice(0, 3).map((a) => (
              <ActivityRow key={a._id} a={a} />
            ))}
          </>
        ) : page === 'Projects' ? (
          <>
            <View style={s.titleRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.eyebrow}>YOUR WORKSPACE</Text>
                <Text style={s.title}>All projects</Text>
                <Text style={s.sub}>Everything your team is building.</Text>
              </View>
              <TouchableOpacity style={s.addBtn} onPress={openNewProject}>
                <Ionicons name="add" size={16} color="white" />
                <Text style={s.addBtnText}>New</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.filters}
            >
              {statuses.map((st) => (
                <TouchableOpacity
                  key={st}
                  onPress={() => setFilter(st)}
                  style={[s.filter, filter === st && s.filterOn]}
                >
                  <Text
                    style={[s.filterText, filter === st && s.filterTextOn]}
                  >
                    {st}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {filtered.length ? (
              filtered.map((p) => (
                <ProjectRow
                  key={p._id}
                  p={p}
                  onPress={() => openEditProject(p)}
                />
              ))
            ) : (
              <Empty
                title="No projects found"
                detail="Try another status or tap New to register a project."
              />
            )}
          </>
        ) : page === 'Team' ? (
          <>
            <View style={s.titleRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.eyebrow}>THE PEOPLE BEHIND THE WORK</Text>
                <Text style={s.title}>Team members</Text>
                <Text style={s.sub}>
                  {members.length} people building together.
                </Text>
              </View>
              {isAdmin && (
                <TouchableOpacity
                  style={s.addBtn}
                  onPress={() => setMemberModalOpen(true)}
                >
                  <Ionicons name="person-add-outline" size={14} color="white" />
                  <Text style={s.addBtnText}>Add</Text>
                </TouchableOpacity>
              )}
            </View>
            {members.map((m) => (
              <TouchableOpacity
                style={s.member}
                key={m._id}
                onPress={() => manageMember(m)}
                disabled={!isAdmin}
              >
                <Text style={s.memberInitial}>
                  {m.name
                    .split(' ')
                    .map((x) => x[0])
                    .join('')
                    .slice(0, 2)}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.memberName}>{m.name}</Text>
                  <Text style={s.memberEmail}>{m.email}</Text>
                </View>
                <Text style={[s.role, m.role === 'Admin' && s.admin]}>
                  {m.role}
                </Text>
              </TouchableOpacity>
            ))}
          </>
        ) : page === 'Activity' ? (
          <>
            <Text style={s.eyebrow}>WORKSPACE TIMELINE</Text>
            <Text style={s.title}>Activities</Text>
            <Text style={s.sub}>Latest updates across your workspace.</Text>
            {activities.length ? (
              activities.map((a) => <ActivityRow key={a._id} a={a} />)
            ) : (
              <Empty
                title="No activity just yet"
                detail="Updates will appear here as they happen."
              />
            )}
          </>
        ) : (
          <>
            <Text style={s.eyebrow}>THE BIG PICTURE</Text>
            <Text style={s.title}>Reports</Text>
            <Text style={s.sub}>Your project snapshot at a glance.</Text>
            <View style={s.reportBox}>
              <Text style={s.statLabel}>TOTAL REGISTERED</Text>
              <Text style={s.statValue}>{stats.totalProjects}</Text>
            </View>
            {statuses.slice(1).map((st) => (
              <View style={s.reportRow} key={st}>
                <Text style={s.memberName}>{st}</Text>
                <Text style={s.reportCount}>
                  {projects.filter((p) => p.status === st).length}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* Project Create / Edit Modal */}
      <Modal
        visible={projectModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setProjectModalOpen(false)}
      >
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={s.sectionTitle}>
              {editingProject ? 'Edit project' : 'Register project'}
            </Text>
            <TextInput
              style={s.input}
              placeholder="Project name"
              value={projectForm.name}
              onChangeText={(name) => setProjectForm({ ...projectForm, name })}
            />
            <TextInput
              style={s.input}
              placeholder="Creator"
              value={projectForm.creator}
              onChangeText={(creator) =>
                setProjectForm({ ...projectForm, creator })
              }
            />
            <TextInput
              style={s.input}
              placeholder="GitHub URL"
              value={projectForm.githubUrl}
              onChangeText={(githubUrl) =>
                setProjectForm({ ...projectForm, githubUrl })
              }
              autoCapitalize="none"
            />
            <TextInput
              style={s.input}
              placeholder="Start date (YYYY-MM-DD)"
              value={projectForm.startDate}
              onChangeText={(startDate) =>
                setProjectForm({ ...projectForm, startDate })
              }
            />
            <TextInput
              style={s.input}
              placeholder="End date (YYYY-MM-DD)"
              value={projectForm.endDate}
              onChangeText={(endDate) =>
                setProjectForm({ ...projectForm, endDate })
              }
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 12, flexGrow: 0 }}
            >
              {projectStatuses.map((st) => (
                <TouchableOpacity
                  key={st}
                  onPress={() => setProjectForm({ ...projectForm, status: st })}
                  style={[s.filter, projectForm.status === st && s.filterOn]}
                >
                  <Text
                    style={[
                      s.filterText,
                      projectForm.status === st && s.filterTextOn,
                    ]}
                  >
                    {st}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={[s.primary, { marginTop: 16 }]}
              onPress={saveProject}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={s.primaryText}>
                  {editingProject ? 'Save changes' : 'Create project'}
                </Text>
              )}
            </TouchableOpacity>
            <View style={s.modalActions}>
              <TouchableOpacity onPress={() => setProjectModalOpen(false)}>
                <Text style={s.link}>Cancel</Text>
              </TouchableOpacity>
              {editingProject && isAdmin && (
                <TouchableOpacity onPress={() => deleteProject(editingProject)}>
                  <Text style={{ color: '#bd554b', fontSize: 11, fontWeight: '600' }}>
                    Delete
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Team Member Modal */}
      <Modal
        visible={memberModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setMemberModalOpen(false)}
      >
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={s.sectionTitle}>Add team member</Text>
            <TextInput
              style={s.input}
              placeholder="Full name"
              value={memberForm.name}
              onChangeText={(name) => setMemberForm({ ...memberForm, name })}
            />
            <TextInput
              style={s.input}
              placeholder="Work email"
              value={memberForm.email}
              onChangeText={(email) => setMemberForm({ ...memberForm, email })}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextInput
              style={s.input}
              placeholder="Temporary password (8+ chars)"
              value={memberForm.password}
              onChangeText={(password) =>
                setMemberForm({ ...memberForm, password })
              }
              secureTextEntry
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {(['Member', 'Admin'] as const).map((r) => (
                <TouchableOpacity
                  key={r}
                  onPress={() => setMemberForm({ ...memberForm, role: r })}
                  style={[s.filter, memberForm.role === r && s.filterOn]}
                >
                  <Text
                    style={[
                      s.filterText,
                      memberForm.role === r && s.filterTextOn,
                    ]}
                  >
                    {r}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={[s.primary, { marginTop: 16 }]}
              onPress={addMember}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={s.primaryText}>Add member</Text>
              )}
            </TouchableOpacity>
            <View style={s.modalActions}>
              <TouchableOpacity onPress={() => setMemberModalOpen(false)}>
                <Text style={s.link}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={s.tabbar}>
        {nav.map((n) => (
          <TouchableOpacity
            key={n.name}
            onPress={() => setPage(n.name)}
            style={s.tab}
          >
            <Ionicons
              name={n.icon}
              size={20}
              color={page === n.name ? blue : '#9aa6b6'}
            />
            <Text style={[s.tabText, page === n.name && s.tabTextOn]}>
              {n.name}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

function ProjectRow({ p, onPress }: { p: Project; onPress?: () => void }) {
  const color =
    p.status === 'Completed'
      ? '#22a47a'
      : p.status === 'In Progress'
        ? blue
        : p.status === 'On Hold'
          ? '#df9342'
          : '#7e8b9d';
  return (
    <TouchableOpacity style={s.project} onPress={onPress}>
      <View style={s.projectIcon}>
        <Ionicons name="code-slash-outline" size={17} color={blue} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.projectName}>{p.name}</Text>
        <Text style={s.projectOwner}>
          {p.creator} · due {new Date(p.endDate).toLocaleDateString()}
        </Text>
      </View>
      <Text style={[s.projectStatus, { color }]}>{p.status}</Text>
    </TouchableOpacity>
  );
}

function ActivityRow({ a }: { a: Activity }) {
  return (
    <View style={s.activity}>
      <View style={s.activityIcon}>
        <Ionicons
          name={a.type === 'member' ? 'person-add-outline' : 'git-branch-outline'}
          size={15}
          color={blue}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.activityText}>
          <Text style={{ fontWeight: '700', color: '#45536a' }}>{a.actor} </Text>
          {a.text}
        </Text>
        <Text style={s.activityWhen}>
          {new Date(a.createdAt).toLocaleString()}
        </Text>
      </View>
    </View>
  );
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={s.empty}>
      <Ionicons name="file-tray-outline" size={26} color="#91a8c9" />
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyText}>{detail}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#f7f9fc' },
  header: {
    height: 58,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderColor: '#edf0f4',
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1d2c43',
    letterSpacing: -0.6,
  },
  userInitial: {
    width: 31,
    height: 31,
    borderRadius: 20,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    backgroundColor: '#e7f0ff',
    color: '#4775bc',
    fontSize: 10,
    fontWeight: '700',
  },
  content: { padding: 19, paddingBottom: 30 },
  eyebrow: {
    fontSize: 9,
    letterSpacing: 1.2,
    color: '#7592c0',
    fontWeight: '700',
    marginBottom: 7,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: blue,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addBtnText: { color: 'white', fontSize: 11, fontWeight: '700' },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: '#1d2c43',
  },
  sub: { fontSize: 11, color: '#8c99aa', marginTop: 6, lineHeight: 17 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 19 },
  stat: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#edf0f4',
    borderRadius: 10,
    padding: 12,
  },
  statLabel: { fontSize: 9, color: '#8996a8', marginTop: 6 },
  statValue: { fontSize: 23, fontWeight: '700', color: '#24334a', marginTop: 3 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 11,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#27364d' },
  link: { fontSize: 10, color: blue, fontWeight: '600' },
  project: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#edf0f4',
    padding: 10,
    borderRadius: 9,
    marginBottom: 8,
  },
  projectIcon: {
    width: 31,
    height: 31,
    borderRadius: 8,
    backgroundColor: '#edf4ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  projectName: { fontSize: 10, fontWeight: '700', color: '#34435a' },
  projectOwner: { fontSize: 8, color: '#99a4b3', marginTop: 4 },
  projectStatus: { fontSize: 8, fontWeight: '700' },
  activity: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderColor: '#eff2f6',
  },
  activityIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#edf4ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityText: { fontSize: 10, lineHeight: 15, color: '#758399' },
  activityWhen: { fontSize: 8, color: '#a4adba', marginTop: 4 },
  filters: { marginVertical: 15, flexGrow: 0 },
  filter: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    backgroundColor: 'white',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#edf0f4',
    marginRight: 6,
  },
  filterOn: { backgroundColor: '#edf4ff', borderColor: '#d9e7ff' },
  filterText: { fontSize: 9, color: '#8290a2' },
  filterTextOn: { color: blue, fontWeight: '700' },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#edf0f4',
    marginTop: 9,
  },
  memberInitial: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    backgroundColor: '#e4efff',
    color: '#537db9',
    fontSize: 11,
    fontWeight: '700',
  },
  memberName: { fontSize: 10, fontWeight: '700', color: '#34435a' },
  memberEmail: { fontSize: 8, color: '#99a4b3', marginTop: 3 },
  role: {
    fontSize: 8,
    color: '#78879a',
    backgroundColor: '#f2f4f7',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },
  admin: { color: '#477bd2', backgroundColor: '#edf4ff' },
  empty: {
    alignItems: 'center',
    padding: 27,
    backgroundColor: 'white',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#edf0f4',
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#46546a',
    marginTop: 9,
  },
  emptyText: {
    fontSize: 9,
    color: '#9ba6b5',
    marginTop: 5,
    textAlign: 'center',
  },
  reportBox: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#edf0f4',
    marginTop: 18,
  },
  reportRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#edf0f4',
    padding: 14,
    marginTop: 8,
    borderRadius: 9,
  },
  reportCount: { fontSize: 11, fontWeight: '700', color: blue },
  tabbar: {
    height: 58,
    flexDirection: 'row',
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderColor: '#edf0f4',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, flex: 1 },
  tabText: { fontSize: 7, color: '#96a2b2' },
  tabTextOn: { color: blue, fontWeight: '700' },
  auth: { flex: 1, backgroundColor: 'white' },
  authInner: { flex: 1, justifyContent: 'center', paddingHorizontal: 27 },
  welcome: {
    fontSize: 25,
    fontWeight: '800',
    color: '#1d2c43',
    letterSpacing: -0.7,
    marginTop: 48,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: '#e4e9f0',
    borderRadius: 7,
    paddingHorizontal: 12,
    marginTop: 13,
    fontSize: 11,
    color: '#40516a',
  },
  error: { minHeight: 20, color: '#bd554b', fontSize: 10, marginTop: 8 },
  primary: {
    height: 44,
    backgroundColor: blue,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  primaryText: { color: 'white', fontSize: 11, fontWeight: '700' },
  switch: {
    textAlign: 'center',
    fontSize: 10,
    color: blue,
    marginTop: 20,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 30, 48, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 18,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
});
