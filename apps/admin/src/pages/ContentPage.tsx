import { useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import {
  createArticle,
  createTeamMember,
  deleteArticle,
  deleteTeamMember,
  listArticles,
  listCityRequests,
  listTeamMembers,
  updateArticle,
  updateTeamMember,
  uploadArticleCover,
  uploadTeamPhoto,
  type AdminArticle,
  type AdminTeamMember,
  type CityRequestRow,
} from '../api/content';
import ConfirmDialog from '../components/ConfirmDialog';
import MarkdownPreview from '../components/MarkdownPreview';
import StatusPill from '../components/StatusPill';
import { colors } from '../constants/brand';
import {
  HELP_TOPICS,
  articlePublicPath,
  composeHelpSummary,
  parseHelpSummary,
  type HelpTopicId,
} from '../constants/helpTopics';
import { formatWinnipegDateTime } from '../utils/format';

type ContentTab = 'articles' | 'team' | 'cities';

const TABS: { key: ContentTab; label: string }[] = [
  { key: 'articles', label: 'Help articles' },
  { key: 'team', label: 'Team' },
  { key: 'cities', label: 'City requests' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

type ArticleEditorDraft = {
  title: string;
  slug: string;
  category: string;
  author: string;
  /** Plain summary / blurb shown to readers (help-topic prefix lives in helpTopicId). */
  summary: string;
  helpTopicId: HelpTopicId | '';
  helpPopular: boolean;
  body: string;
  coverImageUrl: string | null;
  published: boolean;
};

const EMPTY_ARTICLE: ArticleEditorDraft = {
  title: '',
  slug: '',
  category: 'help',
  author: 'Rent Your Ride',
  summary: '',
  helpTopicId: '',
  helpPopular: false,
  body: '',
  coverImageUrl: null,
  published: false,
};

function articleToDraft(article: AdminArticle): ArticleEditorDraft {
  const parsed = parseHelpSummary(article.summary);
  const isHelp = String(article.category || '').toLowerCase() === 'help';
  return {
    title: article.title,
    slug: article.slug,
    category: article.category,
    author: article.author,
    summary: isHelp ? parsed.blurb : article.summary,
    helpTopicId: isHelp ? parsed.topicId : '',
    helpPopular: isHelp ? parsed.popular : false,
    body: article.body,
    coverImageUrl: article.coverImageUrl,
    published: article.published,
  };
}

function draftToSummary(draft: ArticleEditorDraft): string {
  if (String(draft.category || '').toLowerCase() === 'help') {
    return composeHelpSummary({
      topicId: draft.helpTopicId,
      popular: draft.helpPopular,
      blurb: draft.summary,
    });
  }
  return draft.summary;
}

type TeamEditorDraft = {
  name: string;
  role: string;
  bio: string;
  photoUrl: string | null;
  sortOrder: number;
  published: boolean;
};

const EMPTY_TEAM: TeamEditorDraft = {
  name: '',
  role: '',
  bio: '',
  photoUrl: null,
  sortOrder: 0,
  published: true,
};

function teamToDraft(member: AdminTeamMember): TeamEditorDraft {
  return {
    name: member.name,
    role: member.role,
    bio: member.bio,
    photoUrl: member.photoUrl,
    sortOrder: member.sortOrder,
    published: member.published,
  };
}

type ConfirmState =
  | { kind: 'article-save'; published: boolean }
  | { kind: 'article-delete' }
  | { kind: 'team-save' }
  | { kind: 'team-delete' }
  | null;

function escapeCsv(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function downloadCityRequestsCsv(rows: CityRequestRow[]) {
  const header = ['city', 'province', 'email', 'member_id', 'created_at'];
  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [
        escapeCsv(row.city),
        escapeCsv(row.province),
        escapeCsv(row.email),
        escapeCsv(row.userId ?? ''),
        escapeCsv(row.createdAt),
      ].join(','),
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `city-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function listItemSx(selected: boolean) {
  return {
    borderRadius: 2,
    mb: 0.5,
    border: `1px solid ${selected ? colors.teal : colors.separator}`,
    bgcolor: selected ? colors.mint : colors.white,
  };
}

export default function ContentPage() {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') ?? 'articles';
  const tab: ContentTab =
    rawTab === 'team' || rawTab === 'cities' ? rawTab : 'articles';

  const setTab = (next: ContentTab) => {
    const p = new URLSearchParams(params);
    if (next === 'articles') p.delete('tab');
    else p.set('tab', next);
    setParams(p);
  };

  const qc = useQueryClient();
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error' } | null>(
    null,
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h1">Content</Typography>

      <Tabs
        value={tab}
        onChange={(_, value) => setTab(value as ContentTab)}
        sx={{
          minHeight: 40,
          '& .MuiTab-root': { textTransform: 'none', fontWeight: 800, minHeight: 40 },
        }}
      >
        {TABS.map((item) => (
          <Tab key={item.key} value={item.key} label={item.label} />
        ))}
      </Tabs>

      {tab === 'articles' ? (
        <ArticlesTab
          onToast={(message, severity) => setToast({ message, severity })}
          invalidate={() => qc.invalidateQueries({ queryKey: ['admin-articles'] })}
        />
      ) : null}
      {tab === 'team' ? (
        <TeamTab
          onToast={(message, severity) => setToast({ message, severity })}
          invalidate={() => qc.invalidateQueries({ queryKey: ['admin-team'] })}
        />
      ) : null}
      {tab === 'cities' ? <CitiesTab /> : null}

      <Snackbar
        open={!!toast}
        autoHideDuration={5000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={toast?.severity ?? 'success'}
          onClose={() => setToast(null)}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {toast?.message ?? ''}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

function ArticlesTab({
  onToast,
  invalidate,
}: {
  onToast: (message: string, severity: 'success' | 'error') => void;
  invalidate: () => void;
}) {
  const { data: articles = [], isPending, error } = useQuery({
    queryKey: ['admin-articles'],
    queryFn: listArticles,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ArticleEditorDraft>(EMPTY_ARTICLE);
  const [slugTouched, setSlugTouched] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => articles.find((a) => a.id === selectedId) ?? null,
    [articles, selectedId],
  );

  const effectiveSlug = slugTouched && draft.slug ? draft.slug : slugify(draft.title);

  const saveMutation = useMutation({
    mutationFn: async (published: boolean) => {
      if (!draft.title.trim()) throw new Error('A title is required.');
      const payload = {
        title: draft.title.trim(),
        slug: effectiveSlug,
        category: draft.category,
        author: draft.author,
        summary: draftToSummary(draft),
        body: draft.body,
        coverImageUrl: draft.coverImageUrl,
        published,
      };
      return selectedId
        ? updateArticle(selectedId, payload)
        : createArticle(payload);
    },
    onSuccess: (saved) => {
      setSelectedId(saved.id);
      setDraft(articleToDraft(saved));
      setSlugTouched(true);
      invalidate();
      onToast(saved.published ? 'Article published.' : 'Draft saved.', 'success');
      setConfirm(null);
    },
    onError: (err: Error) => {
      onToast(err.message || 'Could not save the article', 'error');
      setConfirm(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!selectedId) return Promise.resolve();
      return deleteArticle(selectedId);
    },
    onSuccess: () => {
      setSelectedId(null);
      setDraft(EMPTY_ARTICLE);
      setSlugTouched(false);
      invalidate();
      onToast('Article deleted.', 'success');
      setConfirm(null);
    },
    onError: (err: Error) => {
      onToast(err.message || 'Could not delete the article', 'error');
      setConfirm(null);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: uploadArticleCover,
    onSuccess: (url) => {
      setDraft((prev) => ({ ...prev, coverImageUrl: url }));
      onToast('Cover uploaded. Save to keep it on the article.', 'success');
    },
    onError: (err: Error) => onToast(err.message || 'Cover upload failed', 'error'),
  });

  function startNew() {
    setSelectedId(null);
    setDraft(EMPTY_ARTICLE);
    setSlugTouched(false);
  }

  function openArticle(article: AdminArticle) {
    setSelectedId(article.id);
    setDraft(articleToDraft(article));
    setSlugTouched(true);
  }

  function update<K extends keyof ArticleEditorDraft>(key: K, value: ArticleEditorDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  const busy = saveMutation.isPending || deleteMutation.isPending || uploadMutation.isPending;

  return (
    <>
      {isPending ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{(error as Error).message || 'Could not load articles'}</Alert>
      ) : (
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 2, boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
              <Button variant="contained" fullWidth onClick={startNew} disabled={busy}>
                New article
              </Button>
              <List sx={{ mt: 1.5, maxHeight: 520, overflow: 'auto' }}>
                {articles.map((article) => (
                  <ListItemButton
                    key={article.id}
                    selected={article.id === selectedId}
                    onClick={() => openArticle(article)}
                    sx={listItemSx(article.id === selectedId)}
                  >
                    <ListItemText
                      primary={article.title}
                      secondary={
                        <StatusPill
                          status={article.published ? 'verified' : 'draft'}
                          label={article.published ? 'Published' : 'Draft'}
                        />
                      }
                      primaryTypographyProps={{ fontWeight: 700 }}
                    />
                  </ListItemButton>
                ))}
                {articles.length === 0 ? (
                  <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                    No articles yet.
                  </Typography>
                ) : null}
              </List>
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 2.5, boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
              <Stack spacing={2}>
                <TextField
                  label="Title"
                  fullWidth
                  value={draft.title}
                  onChange={(e) => update('title', e.target.value)}
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    label="Category"
                    fullWidth
                    value={draft.category}
                    onChange={(e) => update('category', e.target.value)}
                  />
                  <TextField
                    label="Author"
                    fullWidth
                    value={draft.author}
                    onChange={(e) => update('author', e.target.value)}
                  />
                </Stack>
                <TextField
                  label="URL slug"
                  fullWidth
                  value={effectiveSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    update('slug', slugify(e.target.value));
                  }}
                  helperText={articlePublicPath(draft.category, effectiveSlug || '…')}
                />
                {String(draft.category || '').toLowerCase() === 'help' ? (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="flex-start">
                    <FormControl fullWidth size="small">
                      <InputLabel>Help topic</InputLabel>
                      <Select
                        label="Help topic"
                        value={draft.helpTopicId}
                        onChange={(e) =>
                          update('helpTopicId', e.target.value as HelpTopicId | '')
                        }
                      >
                        <MenuItem value="">
                          <em>None</em>
                        </MenuItem>
                        {HELP_TOPICS.map((topic) => (
                          <MenuItem key={topic.id} value={topic.id}>
                            {topic.title}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={draft.helpPopular}
                          onChange={(e) => update('helpPopular', e.target.checked)}
                        />
                      }
                      label="Popular"
                      sx={{ mt: { sm: 0.5 }, whiteSpace: 'nowrap' }}
                    />
                  </Stack>
                ) : null}
                <TextField
                  label="Summary"
                  fullWidth
                  multiline
                  minRows={2}
                  inputProps={{ maxLength: 500 }}
                  value={draft.summary}
                  onChange={(e) => update('summary', e.target.value)}
                  helperText={
                    String(draft.category || '').toLowerCase() === 'help'
                      ? 'Short blurb for readers. Topic is saved as help-topic:… for the website.'
                      : undefined
                  }
                />

                <Box>
                  <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                    Cover image
                  </Typography>
                  <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
                    {draft.coverImageUrl ? (
                      <Box
                        component="img"
                        src={draft.coverImageUrl}
                        alt=""
                        sx={{
                          width: 160,
                          height: 90,
                          objectFit: 'cover',
                          borderRadius: 2,
                          bgcolor: colors.page,
                        }}
                      />
                    ) : (
                      <Box
                        sx={{
                          width: 160,
                          height: 90,
                          borderRadius: 2,
                          bgcolor: colors.page,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: colors.textSecondary,
                          fontSize: '0.85rem',
                        }}
                      >
                        No cover
                      </Box>
                    )}
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" onClick={() => coverInput.current?.click()} disabled={busy}>
                        Upload
                      </Button>
                      {draft.coverImageUrl ? (
                        <Button variant="text" onClick={() => update('coverImageUrl', null)} disabled={busy}>
                          Remove
                        </Button>
                      ) : null}
                    </Stack>
                    <input
                      ref={coverInput}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadMutation.mutate(file);
                        e.target.value = '';
                      }}
                    />
                  </Stack>
                </Box>

                <Box>
                  <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                    Body (markdown)
                  </Typography>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} md={6}>
                      <TextField
                        fullWidth
                        multiline
                        minRows={14}
                        value={draft.body}
                        onChange={(e) => update('body', e.target.value)}
                        placeholder="Write markdown. Blank line = new paragraph."
                      />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <Paper
                        variant="outlined"
                        sx={{
                          p: 2,
                          minHeight: 320,
                          maxHeight: 360,
                          overflow: 'auto',
                          bgcolor: colors.page,
                        }}
                      >
                        <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                          Preview
                        </Typography>
                        <MarkdownPreview body={draft.body} />
                      </Paper>
                    </Grid>
                  </Grid>
                  <Typography variant="caption" color="text.secondary">
                    Blank line = paragraph · ## heading · - bullet · **bold**
                  </Typography>
                </Box>

                <Stack direction="row" flexWrap="wrap" gap={1}>
                  <Button
                    variant="outlined"
                    disabled={busy}
                    onClick={() => setConfirm({ kind: 'article-save', published: false })}
                  >
                    {draft.published ? 'Unpublish' : 'Save draft'}
                  </Button>
                  <Button
                    variant="contained"
                    disabled={busy}
                    onClick={() => setConfirm({ kind: 'article-save', published: true })}
                  >
                    {draft.published ? 'Save changes' : 'Publish'}
                  </Button>
                  {selected?.published ? (
                    <Button
                      component="a"
                      href={`https://${articlePublicPath(selected.category, selected.slug)}`}
                      target="_blank"
                      rel="noreferrer"
                      variant="outlined"
                    >
                      View live
                    </Button>
                  ) : null}
                  {selectedId ? (
                    <Button
                      color="error"
                      variant="outlined"
                      disabled={busy}
                      onClick={() => setConfirm({ kind: 'article-delete' })}
                    >
                      Delete
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      )}

      <ConfirmDialog
        open={confirm?.kind === 'article-save'}
        title={
          confirm?.kind === 'article-save' && confirm.published
            ? draft.published
              ? 'Save published article?'
              : 'Publish article?'
            : confirm?.kind === 'article-save' && draft.published
              ? 'Unpublish article?'
              : 'Save draft?'
        }
        description={
          confirm?.kind === 'article-save' && confirm.published
            ? `“${draft.title.trim() || 'This article'}” will be visible on the website.`
            : confirm?.kind === 'article-save' && draft.published
              ? 'The article will be hidden from the website until you publish again.'
              : 'Save your changes as a draft.'
        }
        confirmLabel={
          confirm?.kind === 'article-save' && confirm.published
            ? draft.published
              ? 'Save'
              : 'Publish'
            : draft.published
              ? 'Unpublish'
              : 'Save draft'
        }
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === 'article-save') saveMutation.mutate(confirm.published);
        }}
        busy={busy}
      />

      <ConfirmDialog
        open={confirm?.kind === 'article-delete'}
        title="Delete article?"
        description="This cannot be undone."
        confirmLabel="Delete"
        confirmColor="error"
        onClose={() => setConfirm(null)}
        onConfirm={() => deleteMutation.mutate()}
        busy={busy}
      />
    </>
  );
}

function TeamTab({
  onToast,
  invalidate,
}: {
  onToast: (message: string, severity: 'success' | 'error') => void;
  invalidate: () => void;
}) {
  const { data: members = [], isPending, error } = useQuery({
    queryKey: ['admin-team'],
    queryFn: listTeamMembers,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<TeamEditorDraft>(EMPTY_TEAM);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!draft.name.trim()) throw new Error('A name is required.');
      const payload = {
        name: draft.name.trim(),
        role: draft.role.trim(),
        bio: draft.bio.trim(),
        photoUrl: draft.photoUrl,
        sortOrder: draft.sortOrder,
        published: draft.published,
      };
      return selectedId
        ? updateTeamMember(selectedId, payload)
        : createTeamMember(payload);
    },
    onSuccess: (saved) => {
      setSelectedId(saved.id);
      setDraft(teamToDraft(saved));
      invalidate();
      onToast(
        saved.published ? 'Saved and showing on About.' : 'Saved and hidden.',
        'success',
      );
      setConfirm(null);
    },
    onError: (err: Error) => {
      onToast(err.message || 'Could not save team member', 'error');
      setConfirm(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!selectedId) return Promise.resolve();
      return deleteTeamMember(selectedId);
    },
    onSuccess: () => {
      setSelectedId(null);
      setDraft(EMPTY_TEAM);
      invalidate();
      onToast('Team member removed.', 'success');
      setConfirm(null);
    },
    onError: (err: Error) => {
      onToast(err.message || 'Could not remove team member', 'error');
      setConfirm(null);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: uploadTeamPhoto,
    onSuccess: (url) => {
      setDraft((prev) => ({ ...prev, photoUrl: url }));
      onToast('Photo uploaded. Save to keep it.', 'success');
    },
    onError: (err: Error) => onToast(err.message || 'Photo upload failed', 'error'),
  });

  function startNew() {
    setSelectedId(null);
    setDraft({ ...EMPTY_TEAM, sortOrder: members.length });
  }

  function openMember(member: AdminTeamMember) {
    setSelectedId(member.id);
    setDraft(teamToDraft(member));
  }

  function update<K extends keyof TeamEditorDraft>(key: K, value: TeamEditorDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  const busy = saveMutation.isPending || deleteMutation.isPending || uploadMutation.isPending;

  return (
    <>
      {isPending ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{(error as Error).message || 'Could not load team'}</Alert>
      ) : (
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 2, boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
              <Button variant="contained" fullWidth onClick={startNew} disabled={busy}>
                Add team member
              </Button>
              <List sx={{ mt: 1.5, maxHeight: 520, overflow: 'auto' }}>
                {members.map((member) => (
                  <ListItemButton
                    key={member.id}
                    selected={member.id === selectedId}
                    onClick={() => openMember(member)}
                    sx={listItemSx(member.id === selectedId)}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center" width="100%">
                      <Avatar src={member.photoUrl ?? undefined} sx={{ width: 36, height: 36 }} />
                      <ListItemText
                        primary={member.name}
                        secondary={
                          <StatusPill
                            status={member.published ? 'verified' : 'unpublished'}
                            label={member.published ? 'Live' : 'Hidden'}
                          />
                        }
                        primaryTypographyProps={{ fontWeight: 700 }}
                      />
                    </Stack>
                  </ListItemButton>
                ))}
                {members.length === 0 ? (
                  <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                    No team members yet.
                  </Typography>
                ) : null}
              </List>
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 2.5, boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
              <Stack spacing={2}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    label="Name"
                    fullWidth
                    value={draft.name}
                    onChange={(e) => update('name', e.target.value)}
                  />
                  <TextField
                    label="Role"
                    fullWidth
                    value={draft.role}
                    onChange={(e) => update('role', e.target.value)}
                  />
                </Stack>
                <TextField
                  label="Bio"
                  fullWidth
                  multiline
                  minRows={6}
                  inputProps={{ maxLength: 4000 }}
                  value={draft.bio}
                  onChange={(e) => update('bio', e.target.value)}
                  helperText="Blank lines between paragraphs. First lines show on the card."
                />

                <Box>
                  <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                    Photo
                  </Typography>
                  <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
                    <Avatar
                      src={draft.photoUrl ?? undefined}
                      sx={{ width: 72, height: 72, bgcolor: colors.page }}
                    >
                      {!draft.photoUrl ? '—' : null}
                    </Avatar>
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" onClick={() => photoInput.current?.click()} disabled={busy}>
                        Upload
                      </Button>
                      {draft.photoUrl ? (
                        <Button variant="text" onClick={() => update('photoUrl', null)} disabled={busy}>
                          Remove
                        </Button>
                      ) : null}
                    </Stack>
                    <input
                      ref={photoInput}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadMutation.mutate(file);
                        e.target.value = '';
                      }}
                    />
                  </Stack>
                </Box>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                  <TextField
                    label="Order"
                    type="number"
                    sx={{ maxWidth: 140 }}
                    value={draft.sortOrder}
                    onChange={(e) => update('sortOrder', Number(e.target.value) || 0)}
                    helperText="Lower shows first"
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={draft.published}
                        onChange={(e) => update('published', e.target.checked)}
                      />
                    }
                    label="Show on About page"
                  />
                </Stack>

                <Stack direction="row" flexWrap="wrap" gap={1}>
                  <Button
                    variant="contained"
                    disabled={busy}
                    onClick={() => setConfirm({ kind: 'team-save' })}
                  >
                    {selectedId ? 'Save changes' : 'Add to team'}
                  </Button>
                  {selectedId ? (
                    <Button
                      color="error"
                      variant="outlined"
                      disabled={busy}
                      onClick={() => setConfirm({ kind: 'team-delete' })}
                    >
                      Remove
                    </Button>
                  ) : null}
                </Stack>
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      )}

      <ConfirmDialog
        open={confirm?.kind === 'team-save'}
        title={selectedId ? 'Save team member?' : 'Add team member?'}
        description={`Update “${draft.name.trim() || 'this person'}” on the About page.`}
        confirmLabel={selectedId ? 'Save' : 'Add'}
        onClose={() => setConfirm(null)}
        onConfirm={() => saveMutation.mutate()}
        busy={busy}
      />

      <ConfirmDialog
        open={confirm?.kind === 'team-delete'}
        title="Remove from team?"
        description={`Remove ${draft.name.trim() || 'this person'} from the About page.`}
        confirmLabel="Remove"
        confirmColor="error"
        onClose={() => setConfirm(null)}
        onConfirm={() => deleteMutation.mutate()}
        busy={busy}
      />
    </>
  );
}

function CitiesTab() {
  const { data, isPending, error } = useQuery({
    queryKey: ['admin-city-requests'],
    queryFn: listCityRequests,
  });

  const cities = data?.cities ?? [];
  const requests = data?.requests ?? [];

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography color="text.secondary">
          Guests who asked to bring Rent Your Ride to their city (latest 500).
        </Typography>
        <Button
          variant="outlined"
          startIcon={<DownloadIcon />}
          disabled={!requests.length}
          onClick={() => downloadCityRequestsCsv(requests)}
        >
          Export CSV
        </Button>
      </Stack>

      {isPending ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : error ? (
        <Alert severity="error">{(error as Error).message || 'Could not load city requests'}</Alert>
      ) : (
        <>
          <Paper sx={{ boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
            <Typography sx={{ px: 2, pt: 2, fontWeight: 800 }}>By city</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>City</TableCell>
                    <TableCell>Province</TableCell>
                    <TableCell align="right">Requests</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cities.map((row) => (
                    <TableRow key={`${row.city}-${row.province}`}>
                      <TableCell>{row.city}</TableCell>
                      <TableCell>{row.province}</TableCell>
                      <TableCell align="right">
                        <Chip label={row.count} size="small" sx={{ fontWeight: 800 }} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {cities.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} align="center">
                        No city requests yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>

          <Divider />

          <Paper sx={{ boxShadow: 'none', border: `1px solid ${colors.separator}` }}>
            <Typography sx={{ px: 2, pt: 2, fontWeight: 800 }}>All requests</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>City</TableCell>
                    <TableCell>Province</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Member</TableCell>
                    <TableCell>Date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.city}</TableCell>
                      <TableCell>{row.province}</TableCell>
                      <TableCell>{row.email}</TableCell>
                      <TableCell>
                        {row.userId ? (
                          <Button
                            component={RouterLink}
                            to={`/members/${row.userId}`}
                            size="small"
                            variant="text"
                          >
                            View member
                          </Button>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>{formatWinnipegDateTime(row.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                  {requests.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No requests yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}
    </Stack>
  );
}