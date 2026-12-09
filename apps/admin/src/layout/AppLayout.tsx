import { useState } from 'react';
import {
  Link as RouterLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  Avatar,
  Box,
  Chip,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import ArticleIcon from '@mui/icons-material/Article';
import BadgeIcon from '@mui/icons-material/Badge';
import DashboardIcon from '@mui/icons-material/Dashboard';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import PeopleIcon from '@mui/icons-material/People';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import ViewCarouselIcon from '@mui/icons-material/ViewCarousel';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../constants/brand';
import { envChipLabel } from '../utils/env';

const drawerWidth = 240;

const nav = [
  { to: '/', label: 'Overview', icon: DashboardIcon, match: (p: string) => p === '/' },
  {
    to: '/trips',
    label: 'Trips',
    icon: DirectionsCarIcon,
    match: (p: string) => p.startsWith('/trips'),
  },
  {
    to: '/members',
    label: 'Members',
    icon: PeopleIcon,
    match: (p: string) => p.startsWith('/members'),
  },
  {
    to: '/listings',
    label: 'Listings',
    icon: ViewCarouselIcon,
    match: (p: string) => p.startsWith('/listings'),
  },
  {
    to: '/payouts',
    label: 'Payouts',
    icon: AccountBalanceIcon,
    match: (p: string) => p.startsWith('/payouts'),
  },
  {
    to: '/support',
    label: 'Support',
    icon: SupportAgentIcon,
    match: (p: string) => p.startsWith('/support'),
  },
  {
    to: '/licences',
    label: 'Licences',
    icon: BadgeIcon,
    match: (p: string) => p.startsWith('/licences'),
  },
  {
    to: '/content',
    label: 'Content',
    icon: ArticleIcon,
    match: (p: string) => p.startsWith('/content'),
  },
] as const;

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, user } = useAuth();

  const email =
    user && typeof user.email === 'string' ? user.email : 'Staff';
  const initial = (email[0] ?? 'A').toUpperCase();
  const env = envChipLabel();

  const runSearch = () => {
    const q = search.trim();
    if (!q) return;
    if (/^ryr-/i.test(q)) {
      navigate(`/trips?q=${encodeURIComponent(q)}`);
      return;
    }
    navigate(`/members?query=${encodeURIComponent(q)}`);
  };

  const drawer = (
    <Box
      sx={{
        height: '100%',
        bgcolor: colors.nightRoad,
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        py: 2.5,
        px: 1.75,
      }}
    >
      <Box sx={{ px: 1.5, pb: 2.5 }}>
        <Typography
          sx={{
            fontFamily: '"Carter One", serif',
            fontSize: '1.35rem',
            color: '#fff',
            lineHeight: 1.1,
          }}
        >
          Rent Your Ride
        </Typography>
        <Typography
          sx={{
            fontWeight: 800,
            fontSize: '0.65rem',
            letterSpacing: '0.12em',
            color: '#9FD9D5',
            mt: 0.5,
          }}
        >
          ADMIN
        </Typography>
      </Box>
      <List sx={{ flex: 1 }}>
        {nav.map((item) => {
          const Icon = item.icon;
          const selected = item.match(location.pathname);
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={selected}
              onClick={() => setMobileOpen(false)}
              sx={{
                borderRadius: 999,
                mb: 0.5,
                color: selected ? '#fff' : 'rgba(254,255,255,0.78)',
                '&.Mui-selected': {
                  bgcolor: colors.teal,
                  color: '#fff',
                  '&:hover': { bgcolor: colors.teal },
                },
                '&:hover': {
                  bgcolor: selected ? colors.teal : 'rgba(255,255,255,0.06)',
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36, color: 'inherit' }}>
                <Icon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontWeight: 700, fontSize: '0.95rem' }}
              />
            </ListItemButton>
          );
        })}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: colors.page }}>
      <Box
        component="nav"
        sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              border: 'none',
            },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              border: 'none',
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Box
          component="header"
          sx={{
            bgcolor: colors.white,
            borderBottom: `1px solid ${colors.separator}`,
            px: { xs: 2, md: 3.5 },
            py: 1.5,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            position: 'sticky',
            top: 0,
            zIndex: (t) => t.zIndex.appBar,
          }}
        >
          <IconButton
            sx={{ display: { md: 'none' } }}
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <MenuIcon />
          </IconButton>
          <TextField
            size="small"
            placeholder="Search members, trips (RYR-…)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runSearch();
            }}
            sx={{
              flex: 1,
              maxWidth: 520,
              '& .MuiOutlinedInput-root': {
                borderRadius: 999,
                bgcolor: colors.page,
                '& fieldset': { border: 'none' },
              },
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: colors.textTertiary }} />
                </InputAdornment>
              ),
            }}
          />
          <Chip
            label={env}
            size="small"
            sx={{
              ml: 'auto',
              fontWeight: 800,
              letterSpacing: '0.08em',
              fontSize: '0.65rem',
              bgcolor: env === 'PRODUCTION' ? colors.errorTint : colors.mint,
              color: env === 'PRODUCTION' ? colors.error : colors.deepTeal,
            }}
          />
          <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} size="small">
            <Avatar
              sx={{
                width: 36,
                height: 36,
                bgcolor: colors.teal,
                fontWeight: 800,
                fontSize: '0.9rem',
              }}
            >
              {initial}
            </Avatar>
          </IconButton>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
          >
            <MenuItem disabled sx={{ opacity: 1, fontWeight: 600 }}>
              {email}
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                signOut();
              }}
            >
              Log out
            </MenuItem>
          </Menu>
        </Box>

        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3.5 }, overflow: 'auto' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}