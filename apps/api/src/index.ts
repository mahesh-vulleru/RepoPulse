import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { Server } from 'socket.io';
import mongoose, { Schema, model } from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { loadEnv } from './env';
import {
  DAY_MS,
  getSaturdayWeekStart,
  istStartOfDay,
  toIstYmd,
} from './weekly';
import {
  deleteFromAppwrite,
  getAppwriteFileBuffer,
  isAppwriteConfigured,
  uploadToAppwrite,
} from './appwrite';
import {
  parsePagination,
  projectCreateSchema,
  projectUpdateSchema,
} from './validation';

const env = loadEnv();
const app = express();
const server = http.createServer(app);
const secret = env.jwtSecret;
const allowedOrigins = Array.isArray(env.webOrigins)
  ? Array.from(new Set([...env.webOrigins, 'https://repopulse-web.vercel.app']))
  : true;
const corsOptions: cors.CorsOptions = {
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};
const io = new Server(server, {
  cors: corsOptions,
  transports: ['polling', 'websocket'],
});

io.use((socket, next) => {
  const token =
    typeof socket.handshake.auth?.token === 'string'
      ? socket.handshake.auth.token
      : '';
  if (!token) {
    next(new Error('Sign in required'));
    return;
  }
  try {
    socket.data.user = jwt.verify(token, secret);
    next();
  } catch {
    next(new Error('Session expired. Sign in again.'));
  }
});

io.on('connection', (socket) => {
  const userName = socket.data.user?.name || 'Unknown';
  console.log(`Socket connected: ${socket.id} (${userName})`);
  socket.on('disconnect', (reason) => {
    console.log(`Socket disconnected: ${socket.id} (${reason})`);
  });
});

const emitUpdate = (
  resource: 'project' | 'team',
  action: 'created' | 'updated' | 'deleted',
  actor: string
) => {
  io.emit('workspace:updated', {
    resource,
    action,
    actor,
    at: new Date().toISOString(),
  });
};

app.use(helmet());
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' },
});

app.use('/api', apiLimiter);

const User = model(
  'User',
  new Schema(
    {
      name: { type: String, required: true },
      email: { type: String, unique: true, required: true, lowercase: true },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ['Admin', 'Member'], default: 'Member' },
      avatar: String,
    },
    { timestamps: true }
  )
);
const uploadsRoot = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadsRoot, { recursive: true });

const allowedExtensions = new Set([
  '.zip', '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.ppt', '.pptx', '.csv', '.txt', '.md', '.json',
  '.png', '.jpg', '.jpeg', '.webp',
]);

const storage = isAppwriteConfigured() || env.nodeEnv === 'production'
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (req, _file, cb) => {
        const dir = path.join(uploadsRoot, String(req.params.id).replace(/[^a-zA-Z0-9_-]/g, ''));
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    });

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(ext)) {
      cb(new Error(`File type ${ext || '(none)'} is not supported.`));
      return;
    }
    cb(null, true);
  },
});

const Project = model(
  'Project',
  new Schema(
    {
      name: { type: String, required: true },
      creator: { type: String, required: true },
      createdById: { type: String, index: true },
      assignedMemberIds: { type: [String], default: [], index: true },
      updatedBy: String,
      githubUrl: { type: String, required: true },
      defaultBranch: { type: String, default: 'main' },
      category: { type: String, default: '' },
      description: { type: String, default: '' },
      priority: {
        type: String,
        enum: ['Low', 'Medium', 'High', 'Critical'],
        default: 'Medium',
      },
      techStack: { type: [String], default: [] },
      startDate: { type: Date, required: true },
      endDate: { type: Date, default: null },
      completionDate: { type: Date },
      localFolderModifiedAt: { type: Date },
      notes: { type: String, default: '' },
      status: {
        type: String,
        enum: ['Planning', 'In Progress', 'Completed', 'On Hold'],
        default: 'Planning',
      },
      progress: { type: Number, default: 0, min: 0, max: 100 },
      archived: { type: Boolean, default: false },
      outputFiles: {
        type: [
          new Schema(
            {
              originalName: { type: String, required: true },
              storedName: { type: String, required: true },
              mimeType: { type: String, required: true },
              size: { type: Number, required: true },
              version: { type: Number, default: 1 },
              uploadedBy: { type: String, required: true },
              uploadedAt: { type: Date, default: Date.now },
            },
            { _id: true }
          ),
        ],
        default: [],
      },
    },
    { timestamps: true }
  )
);
const Task = model(
  'Task',
  new Schema(
    {
      projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
      title: { type: String, required: true },
      assignee: { type: String, default: '' },
      status: { type: String, enum: ['Pending', 'In Progress', 'Completed'], default: 'Pending' },
      dueDate: { type: Date },
      createdBy: { type: String, required: true },
      attachments: {
        type: [
          new Schema(
            {
              originalName: { type: String, required: true },
              storedName: { type: String, required: true },
              mimeType: { type: String, required: true },
              size: { type: Number, required: true },
              version: { type: Number, default: 1 },
              uploadedBy: { type: String, required: true },
              uploadedAt: { type: Date, default: Date.now },
            },
            { _id: true }
          ),
        ],
        default: [],
      },
    },
    { timestamps: true }
  )
);
const Milestone = model(
  'Milestone',
  new Schema(
    {
      projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
      title: { type: String, required: true },
      dueDate: { type: Date, required: true },
      completed: { type: Boolean, default: false },
      createdBy: { type: String, required: true },
    },
    { timestamps: true }
  )
);
const Comment = model(
  'Comment',
  new Schema(
    {
      projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
      parentId: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
      authorId: { type: String, required: true },
      authorName: { type: String, required: true },
      text: { type: String, required: true },
      mentions: { type: [String], default: [] },
    },
    { timestamps: true }
  )
);
const Notification = model(
  'Notification',
  new Schema(
    {
      recipient: { type: String, default: 'all', index: true },
      title: { type: String, required: true },
      message: { type: String, required: true },
      type: { type: String, default: 'info' },
      read: { type: Boolean, default: false },
      projectId: { type: String },
    },
    { timestamps: true }
  )
);

const WorkspaceSetting = model(
  'WorkspaceSetting',
  new Schema(
    {
      key: { type: String, unique: true, default: 'default' },
      name: { type: String, default: 'Engineering' },
      description: {
        type: String,
        default: 'Shared team project & GitHub repository workspace.',
      },
    },
    { timestamps: true }
  )
);

const createNotification = async (
  title: string,
  message: string,
  type: string,
  projectId?: string,
  recipient = 'all'
) => Notification.create({ title, message, type, projectId, recipient });

const syncProjectProgress = async (projectId: string) => {
  const [total, done] = await Promise.all([
    Task.countDocuments({ projectId }),
    Task.countDocuments({ projectId, status: 'Completed' }),
  ]);
  if (total > 0) {
    const progress = Math.round((done / total) * 100);
    await Project.findByIdAndUpdate(projectId, { progress });
  }
};
const Activity = model(
  'Activity',
  new Schema(
    {
      text: { type: String, required: true },
      actor: { type: String, required: true },
      type: String,
    },
    { timestamps: true }
  )
);

type AuthRequest = express.Request & {
  user?: { id: string; role: string; name: string };
};

const auth: express.RequestHandler = (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({ message: 'Sign in required' });
    return;
  }
  try {
    (req as AuthRequest).user = jwt.verify(token, secret) as AuthRequest['user'];
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Sign in again.' });
  }
};

const admin: express.RequestHandler = (req, res, next) => {
  if ((req as AuthRequest).user?.role !== 'Admin') {
    res.status(403).json({ message: 'Administrator access required' });
    return;
  }
  next();
};

const recordActivity = async (text: string, actor: string, type: string) =>
  Activity.create({ text, actor, type });

const safeUser = (u: any) => ({
  _id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  avatar: u.avatar,
});

app.get('/api/health', (_req, res) =>
  res.json({
    ok: true,
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
);

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const input = z
    .object({ email: z.string().email(), password: z.string().min(1) })
    .safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ message: 'Enter a valid email and password.' });
    return;
  }
  const user = await User.findOne({ email: input.data.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(input.data.password, user.passwordHash))) {
    res.status(401).json({ message: 'Email or password is incorrect.' });
    return;
  }
  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    secret,
    { expiresIn: '7d' }
  );
  res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  if (!env.allowRegistration) {
    res.status(403).json({
      message: 'Public registration is disabled. Contact your administrator.',
    });
    return;
  }
  const input = z
    .object({
      name: z.string().trim().min(2),
      email: z.string().email(),
      password: z.string().min(8),
      role: z.enum(['Admin', 'Member']).optional(),
    })
    .safeParse(req.body);
  if (!input.success) {
    res.status(400).json({
      message: 'Use a name, valid email and password of at least 8 characters.',
    });
    return;
  }
  try {
    const user = await User.create({
      name: input.data.name,
      email: input.data.email.toLowerCase(),
      passwordHash: await bcrypt.hash(input.data.password, 12),
      role: 'Member',
    });
    await recordActivity(`${user.name} joined the team`, user.name, 'member');
    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name },
      secret,
      { expiresIn: '7d' }
    );
    res.status(201).json({ token, user: safeUser(user) });
  } catch (e: any) {
    res.status(e.code === 11000 ? 409 : 500).json({
      message:
        e.code === 11000
          ? 'That email is already registered.'
          : 'Could not create account.',
    });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  const user = await User.findById((req as AuthRequest).user?.id);
  if (!user) {
    res.status(404).json({ message: 'Account not found' });
    return;
  }
  res.json({ user: safeUser(user) });
});

app.patch('/api/auth/me', auth, async (req, res) => {
  const input = z
    .object({
      name: z.string().trim().min(2).optional(),
      currentPassword: z.string().optional(),
      newPassword: z.string().min(8).optional(),
    })
    .safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ message: 'Check your name or password (min 8 chars).' });
    return;
  }
  const user = await User.findById((req as AuthRequest).user?.id);
  if (!user) {
    res.status(404).json({ message: 'Account not found' });
    return;
  }
  if (input.data.name) user.name = input.data.name;
  if (input.data.newPassword) {
    if (!input.data.currentPassword || !(await bcrypt.compare(input.data.currentPassword, user.passwordHash))) {
      res.status(400).json({ message: 'Current password is incorrect.' });
      return;
    }
    user.passwordHash = await bcrypt.hash(input.data.newPassword, 12);
  }
  await user.save();
  res.json({ user: safeUser(user) });
});

app.get('/api/settings/status', auth, (_req, res) => {
  res.json({
    api: 'connected',
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    appwrite: isAppwriteConfigured() ? 'configured' : 'not_configured',
    github: process.env.GITHUB_TOKEN?.trim() ? 'configured' : 'not_configured',
  });
});

app.get('/api/projects/weekly-history', auth, async (req, res) => {
  const nowIst = toIstYmd(new Date());
  const year = Number(req.query.year) || Number(nowIst.slice(0, 4));
  const month = Number(req.query.month) || Number(nowIst.slice(5, 7)); // 1..12
  const pad = (n: number) => String(n).padStart(2, '0');
  const monthStart = istStartOfDay(`${year}-${pad(month)}-01`);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const monthEnd = istStartOfDay(`${nextYear}-${pad(nextMonth)}-01`);
  const firstWeekCursor = getSaturdayWeekStart(monthStart);

  const authUser = (req as AuthRequest).user!;
  const isAdmin = authUser.role === 'Admin';
  const filter: any = { createdAt: { $gte: firstWeekCursor, $lt: monthEnd } };
  if (!isAdmin) filter.$or = [{ createdById: authUser.id }, { creator: authUser.name }];

  const [projects, users] = await Promise.all([
    Project.find(filter).sort({ createdAt: 1 }),
    isAdmin ? User.find().sort({ name: 1 }) : User.find({ _id: authUser.id }),
  ]);

  const weeks: any[] = [];
  let cursor = new Date(firstWeekCursor.getTime());
  let weekNumber = 1;
  while (cursor.getTime() < monthEnd.getTime()) {
    const wStart = new Date(cursor.getTime());
    const wEnd = new Date(cursor.getTime() + 7 * 86400000);
    const wProjects = projects.filter((p) => {
      const t = new Date(p.createdAt!).getTime();
      return t >= wStart.getTime() && t < wEnd.getTime();
    });
    const groups = users
      .map((u) => {
        const mp = wProjects.filter((p) => p.createdById === String(u._id) || (!p.createdById && p.creator === u.name));
        return { member: safeUser(u), count: mp.length, projects: mp };
      })
      .filter((g) => g.count > 0);
    weeks.push({
      weekNumber,
      weekStart: toIstYmd(wStart),
      weekEnd: toIstYmd(new Date(wEnd.getTime() - 1)),
      totalProjects: wProjects.length,
      memberCount: groups.length,
      activeCount: wProjects.filter((p) => p.status === 'In Progress').length,
      completedCount: wProjects.filter((p) => p.status === 'Completed').length,
      groups,
    });
    cursor = wEnd;
    weekNumber += 1;
  }
  res.json({ year, month, weeks });
});

app.get('/api/projects/weekly', auth, async (req, res) => {
  const rawDate = typeof req.query.weekStart === 'string' && !Number.isNaN(Date.parse(req.query.weekStart))
    ? new Date(req.query.weekStart)
    : new Date();
  const weekStart = getSaturdayWeekStart(rawDate);
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS);

  const authUser = (req as AuthRequest).user!;
  const isAdmin = authUser.role === 'Admin';
  const filter: any = { createdAt: { $gte: weekStart, $lt: weekEnd } };
  if (!isAdmin) {
    filter.$or = [{ createdById: authUser.id }, { creator: authUser.name }];
  }
  const [projects, users] = await Promise.all([
    Project.find(filter).sort({ createdAt: -1 }),
    isAdmin ? User.find().sort({ name: 1 }) : User.find({ _id: authUser.id }),
  ]);

  const groups = users.map((u) => {
    const memberProjects = projects.filter(
      (p) => p.createdById === String(u._id) || (!p.createdById && p.creator === u.name)
    );
    return { member: safeUser(u), count: memberProjects.length, projects: memberProjects };
  });

  res.json({
    weekStart: weekStart.toISOString().slice(0, 10),
    weekEnd: new Date(weekEnd.getTime() - 1).toISOString().slice(0, 10),
    totalProjects: projects.length,
    groups,
  });
});

app.get('/api/projects', auth, async (req, res) => {
  const { status, search } = req.query;
  let pagination;
  try {
    pagination = parsePagination(req.query as Record<string, unknown>);
  } catch (err) {
    res.status(400).json({ message: (err as Error).message });
    return;
  }

  const filter: any = {};
  if (status && status !== 'All') filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: String(search), $options: 'i' } },
      { creator: { $regex: String(search), $options: 'i' } },
    ];
  }

  if (!pagination.enabled) {
    res.json(await Project.find(filter).sort({ createdAt: -1 }));
    return;
  }

  const [items, total] = await Promise.all([
    Project.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Project.countDocuments(filter),
  ]);
  res.json({
    items,
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
  });
});

app.post('/api/projects', auth, async (req, res) => {
  const input = projectCreateSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({
      message: input.error.issues[0]?.message || 'Check the project details.',
    });
    return;
  }
  const normalizedUrl = input.data.githubUrl.trim().replace(/\/+$/, '');
  const dup = await Project.findOne({ githubUrl: new RegExp(`^${normalizedUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`, 'i') });
  if (dup) {
    res.status(409).json({ message: 'A project with this GitHub repository URL already exists.' });
    return;
  }
  const authUser = (req as AuthRequest).user;
  const actor = authUser?.name || input.data.creator;
  const p = await Project.create({
    ...input.data,
    status: 'Planning',
    endDate: input.data.endDate ? new Date(input.data.endDate) : null,
    creator: actor,
    createdById: authUser?.id,
    githubUrl: normalizedUrl,
    updatedBy: actor,
    completionDate: undefined,
  });
  await recordActivity(`${p.name} was registered`, actor, 'project');
  await createNotification('New project added', `${actor} registered ${p.name}`, 'project', String(p._id));
  emitUpdate('project', 'created', actor);
  res.status(201).json(p);
});

app.patch('/api/projects/:id', auth, async (req, res) => {
  const input = projectUpdateSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({
      message: input.error.issues[0]?.message || 'Check the project details.',
    });
    return;
  }
  const existing = await Project.findById(req.params.id);
  if (!existing) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const authUser = (req as AuthRequest).user!;
  const isOwnerOrAssigned =
    authUser.role === 'Admin' ||
    existing.createdById === authUser.id ||
    existing.creator === authUser.name ||
    (Array.isArray(existing.assignedMemberIds) && existing.assignedMemberIds.includes(authUser.id));
  if (!isOwnerOrAssigned) {
    res.status(403).json({ message: 'You can only edit projects you created or are assigned to.' });
    return;
  }
  const nextStart = input.data.startDate
    ? Date.parse(input.data.startDate)
    : existing.startDate?.getTime();
  const nextEnd = input.data.endDate
    ? Date.parse(input.data.endDate)
    : existing.endDate?.getTime();
  if (nextStart && nextEnd && nextEnd < nextStart) {
    res
      .status(400)
      .json({ message: 'End date must be on or after start date.' });
    return;
  }

  const actor = (req as AuthRequest).user?.name || '';
  const p = await Project.findByIdAndUpdate(
    req.params.id,
    { ...input.data, updatedBy: actor },
    {
      new: true,
      runValidators: true,
    }
  );
  await recordActivity(`${p!.name} was updated`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.json(p);
});

app.delete('/api/projects/:id', auth, async (req, res) => {
  const existing = await Project.findById(req.params.id);
  if (!existing) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const authUser = (req as AuthRequest).user!;
  if (authUser.role !== 'Admin' && existing.createdById !== authUser.id && existing.creator !== authUser.name) {
    res.status(403).json({ message: 'Only an Admin or the project creator can delete this project.' });
    return;
  }
  await existing.deleteOne();
  const actor = authUser.name || '';
  await recordActivity(`${existing.name} was removed`, actor, 'project');
  emitUpdate('project', 'deleted', actor);
  res.status(204).end();
});

app.post('/api/projects/:id/files', auth, upload.array('files', 10), async (req, res) => {
  if (env.nodeEnv === 'production' && !isAppwriteConfigured()) {
    res.status(503).json({
      message: 'Appwrite Storage is not configured in production.',
    });
    return;
  }
  const project = await Project.findById(req.params.id);
  const files = (req.files as Express.Multer.File[]) || [];
  if (!project) {
    files.forEach((f) => { if (f.path) fs.rmSync(f.path, { force: true }); });
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  if (files.length === 0) {
    res.status(400).json({ message: 'Select at least one file to upload.' });
    return;
  }
  const actor = (req as AuthRequest).user?.name || 'Member';
  const added = [];
  for (const f of files) {
    const baseName = path.basename(f.originalname);
    const prevVersions = project.outputFiles.filter((x) => x.originalName === baseName);
    let storedName = f.filename;
    if (isAppwriteConfigured() && f.buffer) {
      const appwriteId = await uploadToAppwrite(f.buffer, baseName);
      storedName = `appwrite:${appwriteId}`;
    }
    added.push({
      originalName: baseName,
      storedName,
      mimeType: f.mimetype || 'application/octet-stream',
      size: f.size,
      version: prevVersions.length + 1,
      uploadedBy: actor,
      uploadedAt: new Date(),
    });
  }
  project.outputFiles.push(...added);
  project.updatedBy = actor;
  await project.save();
  await recordActivity(
    `uploaded ${files.length} file${files.length === 1 ? '' : 's'} to ${project.name}`,
    actor,
    'project'
  );
  await createNotification('Files uploaded', `${actor} uploaded ${files.length} file(s) to ${project.name}`, 'file', String(project._id));
  emitUpdate('project', 'updated', actor);
  res.status(201).json(project);
});

app.get('/api/projects/:id/files/:fileId/download', auth, async (req, res) => {
  const project = await Project.findById(req.params.id);
  const file = project?.outputFiles.id(String(req.params.fileId));
  if (!project || !file) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  if (file.storedName.startsWith('appwrite:')) {
    if (!isAppwriteConfigured()) {
      res.status(503).json({ message: 'Appwrite Storage is not configured.' });
      return;
    }
    const appwriteId = file.storedName.slice('appwrite:'.length);
    const isPreview = req.query.preview === '1';
    const buffer = await getAppwriteFileBuffer(appwriteId, isPreview);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${isPreview ? 'inline' : 'attachment'}; filename="${file.originalName.replace(/"/g, '')}"`
    );
    res.send(buffer);
    return;
  }
  const safeDir = path.join(uploadsRoot, String(project._id));
  const fullPath = path.resolve(safeDir, path.basename(file.storedName));
  if (!fullPath.startsWith(safeDir) || !fs.existsSync(fullPath)) {
    res.status(404).json({ message: 'Stored file not found' });
    return;
  }
  res.setHeader('Content-Type', file.mimeType);
  if (req.query.preview === '1') {
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${file.originalName.replace(/"/g, '')}"`
    );
    res.sendFile(fullPath);
    return;
  }
  res.download(fullPath, file.originalName);
});

app.delete('/api/projects/:id/files/:fileId', auth, async (req, res) => {
  const project = await Project.findById(req.params.id);
  const file = project?.outputFiles.id(String(req.params.fileId));
  if (!project || !file) {
    res.status(404).json({ message: 'File not found' });
    return;
  }
  if (file.storedName.startsWith('appwrite:')) {
    await deleteFromAppwrite(file.storedName.slice('appwrite:'.length));
  } else {
    const safeDir = path.join(uploadsRoot, String(project._id));
    const fullPath = path.resolve(safeDir, path.basename(file.storedName));
    if (fullPath.startsWith(safeDir)) {
      fs.rmSync(fullPath, { force: true });
    }
  }
  const actor = (req as AuthRequest).user?.name || 'Member';
  const removedName = file.originalName;
  file.deleteOne();
  project.updatedBy = actor;
  await project.save();
  await recordActivity(
    `removed ${removedName} from ${project.name}`,
    actor,
    'project'
  );
  emitUpdate('project', 'updated', actor);
  res.status(204).end();
});

app.post('/api/projects/:id/duplicate', auth, async (req, res) => {
  const src = await Project.findById(req.params.id);
  if (!src) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const actor = (req as AuthRequest).user?.name || src.creator;
  const copy = await Project.create({
    name: `${src.name} (Copy)`,
    creator: actor,
    updatedBy: actor,
    githubUrl: `${src.githubUrl}-copy-${Date.now()}`,
    defaultBranch: src.defaultBranch || 'main',
    category: src.category,
    description: src.description,
    priority: src.priority,
    techStack: src.techStack,
    startDate: src.startDate,
    endDate: src.endDate,
    status: 'Planning',
    progress: 0,
    archived: false,
  });
  await recordActivity(`duplicated ${src.name}`, actor, 'project');
  emitUpdate('project', 'created', actor);
  res.status(201).json(copy);
});

app.patch('/api/projects/:id/assign', auth, admin, async (req, res) => {
  const input = z.object({ assignedMemberIds: z.array(z.string().min(1)) }).safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ message: 'Invalid assignment list.' });
    return;
  }
  const p = await Project.findByIdAndUpdate(
    req.params.id,
    { assignedMemberIds: Array.from(new Set(input.data.assignedMemberIds)), updatedBy: (req as AuthRequest).user?.name || '' },
    { new: true }
  );
  if (!p) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const actor = (req as AuthRequest).user?.name || '';
  await recordActivity(`updated assignments for ${p.name}`, actor, 'project');
  await createNotification('Project assignment updated', `${actor} updated assignments for ${p.name}`, 'project', String(p._id));
  emitUpdate('project', 'updated', actor);
  res.json(p);
});

app.patch('/api/projects/:id/archive', auth, async (req, res) => {
  const existing = await Project.findById(req.params.id);
  if (!existing) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const authUser = (req as AuthRequest).user!;
  const allowed =
    authUser.role === 'Admin' ||
    existing.createdById === authUser.id ||
    existing.creator === authUser.name ||
    (Array.isArray(existing.assignedMemberIds) && existing.assignedMemberIds.includes(authUser.id));
  if (!allowed) {
    res.status(403).json({ message: 'Not authorized to archive this project.' });
    return;
  }
  const archived = Boolean(req.body?.archived ?? true);
  existing.archived = archived;
  await existing.save();
  const p = existing;
  const actor = (req as AuthRequest).user?.name || '';
  await recordActivity(`${archived ? 'archived' : 'unarchived'} ${p.name}`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.json(p);
});

// Team GitHub Activity & Webhooks
const parseGitHubUrl = (url: string) => {
  const m = String(url || '').match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/i, '') };
};

const githubHeaders = () => {
  const h: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'RepoPulse' };
  if (process.env.GITHUB_TOKEN?.trim()) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  return h;
};

app.get('/api/github/overview', auth, async (_req, res) => {
  const projects = await Project.find({ archived: { $ne: true } }).sort({ createdAt: -1 });
  const repositories = projects.map((p) => {
    const parsed = parseGitHubUrl(p.githubUrl);
    return {
      projectId: String(p._id),
      projectName: p.name,
      creator: p.creator,
      status: p.status,
      defaultBranch: p.defaultBranch || 'main',
      githubUrl: p.githubUrl,
      owner: parsed?.owner || null,
      repo: parsed?.repo || null,
      connected: Boolean(parsed),
    };
  });
  res.json({
    totalProjects: projects.length,
    connectedCount: repositories.filter((r) => r.connected).length,
    missingUrlCount: repositories.filter((r) => !r.connected).length,
    tokenConfigured: Boolean(process.env.GITHUB_TOKEN?.trim()),
    repositories,
  });
});

app.get('/api/github/repositories/:projectId', auth, async (req, res) => {
  const p = await Project.findById(req.params.projectId);
  if (!p) { res.status(404).json({ message: 'Project not found' }); return; }
  const parsed = parseGitHubUrl(p.githubUrl);
  if (!parsed) { res.status(400).json({ message: 'Invalid or missing GitHub repository URL.' }); return; }
  const headers = githubHeaders();
  const base = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
  try {
    const [repoRes, commitsRes, pullsRes, branchesRes, contribRes] = await Promise.all([
      fetch(base, { headers }),
      fetch(`${base}/commits?per_page=10`, { headers }),
      fetch(`${base}/pulls?state=all&per_page=10`, { headers }),
      fetch(`${base}/branches?per_page=15`, { headers }),
      fetch(`${base}/contributors?per_page=10`, { headers }),
    ]);
    if (!repoRes.ok) {
      const rateLimited = repoRes.status === 403 && repoRes.headers.get('x-ratelimit-remaining') === '0';
      res.json({
        available: false,
        owner: parsed.owner,
        repo: parsed.repo,
        defaultBranch: p.defaultBranch || 'main',
        syncedAt: new Date().toISOString(),
        message: rateLimited
          ? 'GitHub API rate limit reached. Try again later or configure GITHUB_TOKEN.'
          : 'Repository unavailable or private without GITHUB_TOKEN.',
      });
      return;
    }
    const repoData: any = await repoRes.json();
    const commits: any[] = commitsRes.ok ? await commitsRes.json() : [];
    const pulls: any[] = pullsRes.ok ? await pullsRes.json() : [];
    const branches: any[] = branchesRes.ok ? await branchesRes.json() : [];
    const contributors: any[] = contribRes.ok ? await contribRes.json() : [];
    res.json({
      available: true,
      owner: parsed.owner,
      repo: parsed.repo,
      description: repoData.description || '',
      language: repoData.language || 'Unknown',
      visibility: repoData.private ? 'Private' : 'Public',
      defaultBranch: repoData.default_branch,
      stars: repoData.stargazers_count,
      forks: repoData.forks_count,
      openIssues: repoData.open_issues_count,
      createdAt: repoData.created_at,
      updatedAt: repoData.pushed_at || repoData.updated_at,
      syncedAt: new Date().toISOString(),
      commits: commits.map((c) => ({
        sha: String(c.sha).slice(0, 7),
        message: c.commit?.message?.split('\n')[0] || '',
        author: c.commit?.author?.name || c.author?.login || 'Unknown',
        avatar: c.author?.avatar_url || '',
        date: c.commit?.author?.date,
        url: c.html_url,
      })),
      pulls: pulls.map((pr) => ({
        number: pr.number,
        title: pr.title,
        state: pr.merged_at ? 'merged' : pr.state,
        author: pr.user?.login || 'Unknown',
        createdAt: pr.created_at,
        url: pr.html_url,
        source: pr.head?.ref,
        target: pr.base?.ref,
      })),
      branches: branches.map((b) => ({ name: b.name, sha: String(b.commit?.sha || '').slice(0, 7) })),
      contributors: contributors.map((c) => ({ login: c.login, avatar: c.avatar_url, contributions: c.contributions })),
    });
  } catch {
    res.json({ available: false, owner: parsed.owner, repo: parsed.repo, defaultBranch: p.defaultBranch || 'main', syncedAt: new Date().toISOString(), message: 'Could not reach GitHub API.' });
  }
});

app.post('/api/github/webhooks', async (req, res) => {
  const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  if (secret) {
    const sig = String(req.headers['x-hub-signature-256'] || '');
    const expected = `sha256=${crypto.createHmac('sha256', secret).update(JSON.stringify(req.body || {})).digest('hex')}`;
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ message: 'Invalid webhook signature.' });
      return;
    }
  }
  const event = String(req.headers['x-github-event'] || 'ping');
  const repoFull = String(req.body?.repository?.full_name || '');
  const sender = String(req.body?.sender?.login || 'GitHub');
  if (event === 'ping') { res.json({ ok: true, event }); return; }
  if (repoFull) {
    await recordActivity(`${event} event on ${repoFull}`, sender, 'project');
    emitUpdate('project', 'updated', sender);
  }
  res.json({ ok: true, event });
});

app.get('/api/projects/:id/github', auth, async (req, res) => {
  const p = await Project.findById(req.params.id);
  if (!p) {
    res.status(404).json({ message: 'Project not found' });
    return;
  }
  const match = p.githubUrl.match(/github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
  if (!match) {
    res.status(400).json({ message: 'Invalid GitHub repository URL' });
    return;
  }
  const owner = match[1];
  const repo = match[2].replace(/\.git$/, '');
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'RepoPulse' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const [repoRes, commitsRes, branchesRes, pullsRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers }),
      fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=5`, { headers }),
      fetch(`https://api.github.com/repos/${owner}/${repo}/branches?per_page=10`, { headers }),
      fetch(`https://api.github.com/repos/${owner}/${repo}/pulls?state=open&per_page=5`, { headers }),
    ]);
    if (!repoRes.ok) {
      const rateLimited = repoRes.status === 403 && repoRes.headers.get('x-ratelimit-remaining') === '0';
      res.json({
        owner,
        repo,
        defaultBranch: p.defaultBranch || 'main',
        available: false,
        syncedAt: new Date().toISOString(),
        message: rateLimited
          ? 'GitHub API rate limit reached. Try again later or configure GITHUB_TOKEN.'
          : 'GitHub API unavailable or private repo without GITHUB_TOKEN.',
      });
      return;
    }
    const repoData: any = await repoRes.json();
    const commits: any[] = commitsRes.ok ? await commitsRes.json() : [];
    const branches: any[] = branchesRes.ok ? await branchesRes.json() : [];
    const pulls: any[] = pullsRes.ok ? await pullsRes.json() : [];
    res.json({
      available: true,
      owner,
      repo,
      description: repoData.description || '',
      language: repoData.language || 'Unknown',
      visibility: repoData.private ? 'Private' : 'Public',
      defaultBranch: repoData.default_branch,
      updatedAt: repoData.pushed_at || repoData.updated_at,
      syncedAt: new Date().toISOString(),
      stars: repoData.stargazers_count,
      openIssues: repoData.open_issues_count,
      commits: commits.map((c) => ({ sha: String(c.sha).slice(0, 7), message: c.commit?.message?.split('\n')[0] || '', author: c.commit?.author?.name || '', date: c.commit?.author?.date })),
      branches: branches.map((b) => b.name),
      pulls: pulls.map((pr) => ({ number: pr.number, title: pr.title, user: pr.user?.login || '' })),
    });
  } catch {
    res.json({ owner, repo, defaultBranch: p.defaultBranch || 'main', available: false, message: 'Could not reach GitHub API.' });
  }
});

// Tasks
app.get('/api/tasks', auth, async (req, res) => {
  const filter: any = {};
  if (req.query.projectId) filter.projectId = req.query.projectId;
  res.json(await Task.find(filter).sort({ createdAt: -1 }));
});
app.post('/api/tasks', auth, async (req, res) => {
  const input = z.object({ projectId: z.string().min(1), title: z.string().trim().min(2), assignee: z.string().optional(), status: z.enum(['Pending', 'In Progress', 'Completed']).default('Pending'), dueDate: z.string().optional() }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Invalid task details.' }); return; }
  const actor = (req as AuthRequest).user?.name || '';
  const task = await Task.create({ ...input.data, dueDate: input.data.dueDate || undefined, createdBy: actor });
  await syncProjectProgress(input.data.projectId);
  await recordActivity(`added task "${task.title}"`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.status(201).json(task);
});
app.patch('/api/tasks/:id', auth, async (req, res) => {
  const input = z.object({ title: z.string().trim().min(2).optional(), assignee: z.string().optional(), status: z.enum(['Pending', 'In Progress', 'Completed']).optional(), dueDate: z.string().optional() }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Invalid task update.' }); return; }
  const task = await Task.findByIdAndUpdate(req.params.id, input.data, { new: true });
  if (!task) { res.status(404).json({ message: 'Task not found' }); return; }
  await syncProjectProgress(String(task.projectId));
  const actor = (req as AuthRequest).user?.name || '';
  await recordActivity(`updated task "${task.title}" (${task.status})`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.json(task);
});
app.delete('/api/tasks/:id', auth, async (req, res) => {
  const task = await Task.findByIdAndDelete(req.params.id);
  if (!task) { res.status(404).json({ message: 'Task not found' }); return; }
  await syncProjectProgress(String(task.projectId));
  const actor = (req as AuthRequest).user?.name || '';
  emitUpdate('project', 'updated', actor);
  res.status(204).end();
});

app.post('/api/tasks/:id/files', auth, upload.array('files', 10), async (req, res) => {
  if (env.nodeEnv === 'production' && !isAppwriteConfigured()) {
    res.status(503).json({ message: 'Appwrite Storage is not configured in production.' });
    return;
  }
  const task = await Task.findById(req.params.id);
  const files = (req.files as Express.Multer.File[]) || [];
  if (!task) {
    files.forEach((f) => { if (f.path) fs.rmSync(f.path, { force: true }); });
    res.status(404).json({ message: 'Task not found' });
    return;
  }
  if (files.length === 0) {
    res.status(400).json({ message: 'Select at least one file to upload.' });
    return;
  }
  const actor = (req as AuthRequest).user?.name || 'Member';
  const uploadedIds: string[] = [];
  try {
    const added = [];
    for (const f of files) {
      const baseName = path.basename(f.originalname);
      let storedName = f.filename;
      if (isAppwriteConfigured() && f.buffer) {
        const appwriteId = await uploadToAppwrite(f.buffer, baseName);
        uploadedIds.push(appwriteId);
        storedName = `appwrite:${appwriteId}`;
      }
      added.push({
        originalName: baseName,
        storedName,
        mimeType: f.mimetype || 'application/octet-stream',
        size: f.size,
        version: 1,
        uploadedBy: actor,
        uploadedAt: new Date(),
      });
    }
    task.attachments.push(...added);
    await task.save();
    await recordActivity(`attached ${files.length} file(s) to task "${task.title}"`, actor, 'project');
    emitUpdate('project', 'updated', actor);
    res.status(201).json(task);
  } catch (err) {
    for (const id of uploadedIds) {
      await deleteFromAppwrite(id).catch(() => {});
    }
    res.status(500).json({ message: (err as Error).message || 'Upload failed.' });
  }
});

app.get('/api/tasks/:id/files/:fileId/download', auth, async (req, res) => {
  const task = await Task.findById(req.params.id);
  const file = task?.attachments.id(String(req.params.fileId));
  if (!task || !file) {
    res.status(404).json({ message: 'Attachment not found' });
    return;
  }
  if (file.storedName.startsWith('appwrite:')) {
    if (!isAppwriteConfigured()) {
      res.status(503).json({ message: 'Appwrite Storage is not configured.' });
      return;
    }
    const buffer = await getAppwriteFileBuffer(file.storedName.slice('appwrite:'.length), req.query.preview === '1');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${req.query.preview === '1' ? 'inline' : 'attachment'}; filename="${file.originalName.replace(/"/g, '')}"`);
    res.send(buffer);
    return;
  }
  const safeDir = path.join(uploadsRoot, String(task._id));
  const fullPath = path.resolve(safeDir, path.basename(file.storedName));
  if (!fullPath.startsWith(safeDir) || !fs.existsSync(fullPath)) {
    res.status(404).json({ message: 'Stored file not found' });
    return;
  }
  res.setHeader('Content-Type', file.mimeType);
  if (req.query.preview === '1') {
    res.setHeader('Content-Disposition', `inline; filename="${file.originalName.replace(/"/g, '')}"`);
    res.sendFile(fullPath);
    return;
  }
  res.download(fullPath, file.originalName);
});

app.delete('/api/tasks/:id/files/:fileId', auth, async (req, res) => {
  const task = await Task.findById(req.params.id);
  const file = task?.attachments.id(String(req.params.fileId));
  if (!task || !file) {
    res.status(404).json({ message: 'Attachment not found' });
    return;
  }
  if (file.storedName.startsWith('appwrite:')) {
    await deleteFromAppwrite(file.storedName.slice('appwrite:'.length));
  } else {
    const safeDir = path.join(uploadsRoot, String(task._id));
    const fullPath = path.resolve(safeDir, path.basename(file.storedName));
    if (fullPath.startsWith(safeDir)) fs.rmSync(fullPath, { force: true });
  }
  const actor = (req as AuthRequest).user?.name || 'Member';
  const removedName = file.originalName;
  file.deleteOne();
  await task.save();
  await recordActivity(`removed ${removedName} from task "${task.title}"`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.status(204).end();
});

// Milestones
app.get('/api/milestones', auth, async (req, res) => {
  const filter: any = {};
  if (req.query.projectId) filter.projectId = req.query.projectId;
  res.json(await Milestone.find(filter).sort({ dueDate: 1 }));
});
app.post('/api/milestones', auth, async (req, res) => {
  const input = z.object({ projectId: z.string().min(1), title: z.string().trim().min(2), dueDate: z.string().min(1) }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Invalid milestone details.' }); return; }
  const actor = (req as AuthRequest).user?.name || '';
  const ms = await Milestone.create({ ...input.data, createdBy: actor });
  await recordActivity(`added milestone "${ms.title}"`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.status(201).json(ms);
});
app.patch('/api/milestones/:id', auth, async (req, res) => {
  const ms = await Milestone.findByIdAndUpdate(req.params.id, { completed: Boolean(req.body?.completed), ...(req.body?.title ? { title: req.body.title } : {}) }, { new: true });
  if (!ms) { res.status(404).json({ message: 'Milestone not found' }); return; }
  const actor = (req as AuthRequest).user?.name || '';
  await recordActivity(`${ms.completed ? 'completed' : 'reopened'} milestone "${ms.title}"`, actor, 'project');
  emitUpdate('project', 'updated', actor);
  res.json(ms);
});
app.delete('/api/milestones/:id', auth, async (req, res) => {
  const ms = await Milestone.findByIdAndDelete(req.params.id);
  if (!ms) { res.status(404).json({ message: 'Milestone not found' }); return; }
  emitUpdate('project', 'updated', (req as AuthRequest).user?.name || '');
  res.status(204).end();
});

// Global search across Projects, Tasks, Milestones, Team
app.get('/api/search', auth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ projects: [], tasks: [], milestones: [], members: [] });
    return;
  }
  const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const [projects, tasks, milestones, members] = await Promise.all([
    Project.find({ $or: [{ name: rx }, { creator: rx }, { category: rx }] }).limit(5),
    Task.find({ $or: [{ title: rx }, { assignee: rx }] }).limit(5),
    Milestone.find({ title: rx }).limit(5),
    User.find({ $or: [{ name: rx }, { email: rx }] }).limit(5),
  ]);
  res.json({
    projects,
    tasks,
    milestones,
    members: members.map(safeUser),
  });
});

// Task comments (reuses existing Comment model)
app.get('/api/tasks/:id/comments', auth, async (req, res) => {
  res.json(await Comment.find({ projectId: req.params.id }).sort({ createdAt: 1 }));
});
app.post('/api/tasks/:id/comments', auth, async (req, res) => {
  const input = z.object({ text: z.string().trim().min(1).max(2000), parentId: z.string().nullable().optional() }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Enter a comment.' }); return; }
  const task = await Task.findById(req.params.id);
  if (!task) { res.status(404).json({ message: 'Task not found' }); return; }
  const user = (req as AuthRequest).user!;
  const rawMentions = Array.from(input.data.text.matchAll(/@([A-Za-z0-9_]+)/g)).map((m) => m[1].toLowerCase());
  const team = rawMentions.length ? await User.find({}, { name: 1, email: 1 }) : [];
  const validMentions = team
    .filter((u) => rawMentions.some((m) => u.name.toLowerCase().includes(m) || u.email.toLowerCase().startsWith(m)))
    .map((u) => u.name);
  const comment = await Comment.create({
    projectId: req.params.id,
    parentId: input.data.parentId || null,
    authorId: user.id,
    authorName: user.name,
    text: input.data.text,
    mentions: validMentions,
  });
  await recordActivity(`commented on task "${task.title}"`, user.name, 'project');
  if (validMentions.length) {
    await createNotification('Mention in task comment', `${user.name} mentioned ${validMentions.join(', ')} on "${task.title}"`, 'mention', String(task.projectId));
  }
  emitUpdate('project', 'updated', user.name);
  res.status(201).json(comment);
});
app.patch('/api/comments/:id', auth, async (req, res) => {
  const input = z.object({ text: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Enter a valid comment.' }); return; }
  const c = await Comment.findById(req.params.id);
  if (!c) { res.status(404).json({ message: 'Comment not found' }); return; }
  if (c.authorId !== (req as AuthRequest).user?.id) {
    res.status(403).json({ message: 'You can only edit your own comments.' });
    return;
  }
  c.text = input.data.text;
  await c.save();
  emitUpdate('project', 'updated', (req as AuthRequest).user?.name || '');
  res.json(c);
});

// Comments
app.get('/api/projects/:id/comments', auth, async (req, res) => {
  res.json(await Comment.find({ projectId: req.params.id }).sort({ createdAt: 1 }));
});
app.post('/api/projects/:id/comments', auth, async (req, res) => {
  const input = z.object({ text: z.string().trim().min(1).max(2000), parentId: z.string().nullable().optional() }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Enter a comment.' }); return; }
  const user = (req as AuthRequest).user!;
  const mentions = Array.from(input.data.text.matchAll(/@([A-Za-z0-9_]+)/g)).map((m) => m[1]);
  const comment = await Comment.create({
    projectId: req.params.id,
    parentId: input.data.parentId || null,
    authorId: user.id,
    authorName: user.name,
    text: input.data.text,
    mentions,
  });
  await recordActivity(`commented on a project`, user.name, 'project');
  if (mentions.length) {
    await createNotification('Mention in comment', `${user.name} mentioned ${mentions.join(', ')}`, 'mention', String(req.params.id));
  }
  emitUpdate('project', 'updated', user.name);
  res.status(201).json(comment);
});
app.delete('/api/comments/:id', auth, async (req, res) => {
  const c = await Comment.findById(req.params.id);
  if (!c) { res.status(404).json({ message: 'Comment not found' }); return; }
  if (c.authorId !== (req as AuthRequest).user?.id && (req as AuthRequest).user?.role !== 'Admin') {
    res.status(403).json({ message: 'You can only delete your own comments.' });
    return;
  }
  await c.deleteOne();
  emitUpdate('project', 'updated', (req as AuthRequest).user?.name || '');
  res.status(204).end();
});

// Shared workspace settings
app.get('/api/workspace', auth, async (_req, res) => {
  let doc = await WorkspaceSetting.findOne({ key: 'default' });
  if (!doc) doc = await WorkspaceSetting.create({ key: 'default' });
  res.json({ name: doc.name, description: doc.description });
});
app.patch('/api/workspace', auth, admin, async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(500).optional() }).safeParse(req.body);
  if (!input.success) { res.status(400).json({ message: 'Provide a valid workspace name.' }); return; }
  const doc = await WorkspaceSetting.findOneAndUpdate(
    { key: 'default' },
    { name: input.data.name, ...(input.data.description !== undefined ? { description: input.data.description } : {}) },
    { new: true, upsert: true }
  );
  emitUpdate('team', 'updated', (req as AuthRequest).user?.name || '');
  res.json({ name: doc.name, description: doc.description });
});

// Notifications (recipient-scoped)
app.get('/api/notifications', auth, async (req, res) => {
  const uid = (req as AuthRequest).user!.id;
  res.json(await Notification.find({ recipient: { $in: ['all', uid] } }).sort({ createdAt: -1 }).limit(50));
});
app.patch('/api/notifications/:id/read', auth, async (req, res) => {
  const uid = (req as AuthRequest).user!.id;
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: { $in: ['all', uid] } },
    { read: true },
    { new: true }
  );
  if (!n) { res.status(404).json({ message: 'Notification not found' }); return; }
  res.json(n);
});
app.post('/api/notifications/read-all', auth, async (req, res) => {
  const uid = (req as AuthRequest).user!.id;
  await Notification.updateMany({ read: false, recipient: { $in: ['all', uid] } }, { read: true });
  res.json({ ok: true });
});

app.get('/api/team', auth, async (_req, res) =>
  res.json((await User.find().sort({ createdAt: 1 })).map(safeUser))
);

app.post('/api/team', auth, admin, async (req, res) => {
  const input = z
    .object({
      name: z.string().trim().min(2),
      email: z.string().email(),
      password: z.string().min(8),
      role: z.enum(['Admin', 'Member']),
    })
    .safeParse(req.body);
  if (!input.success) {
    res.status(400).json({
      message:
        'Enter a name, valid email, role and password of at least 8 characters.',
    });
    return;
  }
  try {
    const user = await User.create({
      ...input.data,
      email: input.data.email.toLowerCase(),
      passwordHash: await bcrypt.hash(input.data.password, 12),
    });
    await recordActivity(
      `${user.name} joined the team`,
      (req as AuthRequest).user?.name || '',
      'member'
    );
    res.status(201).json(safeUser(user));
  } catch (e: any) {
    res.status(e.code === 11000 ? 409 : 500).json({
      message:
        e.code === 11000
          ? 'That email is already registered.'
          : 'Could not add member.',
    });
  }
});

app.patch('/api/team/:id', auth, admin, async (req, res) => {
  const input = z
    .object({
      name: z.string().trim().min(2).optional(),
      role: z.enum(['Admin', 'Member']).optional(),
    })
    .safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ message: 'Invalid team update.' });
    return;
  }
  if (
    req.params.id === (req as AuthRequest).user?.id &&
    input.data.role === 'Member'
  ) {
    res
      .status(400)
      .json({ message: 'You cannot remove your own administrator role.' });
    return;
  }
  const member = await User.findByIdAndUpdate(req.params.id, input.data, {
    new: true,
  });
  if (!member) {
    res.status(404).json({ message: 'Team member not found.' });
    return;
  }
  res.json(safeUser(member));
});

app.delete('/api/team/:id', auth, admin, async (req, res) => {
  if (req.params.id === (req as AuthRequest).user?.id) {
    res.status(400).json({ message: 'You cannot remove your own account.' });
    return;
  }
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) {
    res.status(404).json({ message: 'Team member not found.' });
    return;
  }
  await recordActivity(
    `${user.name} left the team`,
    (req as AuthRequest).user?.name || '',
    'member'
  );
  res.status(204).end();
});

app.get('/api/activities', auth, async (req, res) => {
  let pagination;
  try {
    pagination = parsePagination(req.query as Record<string, unknown>);
  } catch (err) {
    res.status(400).json({ message: (err as Error).message });
    return;
  }

  const filter: any = {};
  if (req.query.projectId) filter.projectId = String(req.query.projectId);
  if (req.query.type) filter.type = String(req.query.type);

  if (!pagination.enabled) {
    res.json(await Activity.find(filter).sort({ createdAt: -1 }).limit(40));
    return;
  }

  const [items, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    Activity.countDocuments(filter),
  ]);
  res.json({
    items,
    page: pagination.page,
    limit: pagination.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
  });
});

app.get('/api/dashboard', auth, async (_req, res) => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextWeek = new Date(now.getTime() + 7 * 86400000);
  const [
    totalProjects,
    inProgress,
    completed,
    notStarted,
    onHold,
    overdue,
    createdToday,
    createdThisMonth,
    completedThisMonth,
    teamMembers,
    recentProjects,
    upcomingDeadlines,
    activities,
    allProjects,
  ] = await Promise.all([
    Project.countDocuments({ archived: { $ne: true } }),
    Project.countDocuments({ status: 'In Progress', archived: { $ne: true } }),
    Project.countDocuments({ status: 'Completed', archived: { $ne: true } }),
    Project.countDocuments({ status: 'Planning', archived: { $ne: true } }),
    Project.countDocuments({ status: 'On Hold', archived: { $ne: true } }),
    Project.countDocuments({ status: { $ne: 'Completed' }, endDate: { $lt: now }, archived: { $ne: true } }),
    Project.countDocuments({ createdAt: { $gte: startOfDay } }),
    Project.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Project.countDocuments({ status: 'Completed', updatedAt: { $gte: startOfMonth } }),
    User.countDocuments(),
    Project.find({ archived: { $ne: true } }).sort({ createdAt: -1 }).limit(5),
    Project.find({ status: { $ne: 'Completed' }, endDate: { $gte: startOfDay, $lte: nextWeek }, archived: { $ne: true } }).sort({ endDate: 1 }).limit(5),
    Activity.find().sort({ createdAt: -1 }).limit(5),
    Project.find({ archived: { $ne: true } }),
  ]);
  const memberMap: Record<string, { name: string; total: number; active: number; completed: number }> = {};
  for (const p of allProjects) {
    const key = p.creator || 'Unknown';
    memberMap[key] ||= { name: key, total: 0, active: 0, completed: 0 };
    memberMap[key].total += 1;
    if (p.status === 'Completed') memberMap[key].completed += 1;
    else if (p.status === 'In Progress') memberMap[key].active += 1;
  }
  res.json({
    stats: { totalProjects, inProgress, completed, notStarted, onHold, overdue, createdToday, createdThisMonth, completedThisMonth, teamMembers },
    recentProjects,
    upcomingDeadlines,
    memberStats: Object.values(memberMap),
    activities,
  });
});

app.get('/api/reports', auth, async (_req, res) => {
  const projects = await Project.find().sort({ createdAt: -1 });
  const grouped = await Project.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  res.json({
    total: projects.length,
    statuses: grouped.map((x) => ({ status: x._id, count: x.count })),
    projects,
  });
});

app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ message: err.message });
      return;
    }
    if (typeof err?.message === 'string' && err.message.startsWith('File type ')) {
      res.status(400).json({ message: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ message: 'Something went wrong.' });
  }
);

async function start() {
  try {
    await mongoose.connect(env.mongodbUri);
    console.log('Connected to MongoDB');
    server.listen(env.port, () =>
      console.log(`RepoPulse API listening on http://localhost:${env.port}`)
    );
  } catch (error) {
    console.error('API startup failed:', error);
    process.exit(1);
  }
}

void start();
