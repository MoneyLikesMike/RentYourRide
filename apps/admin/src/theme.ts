import { createTheme } from '@mui/material/styles';
import { colors } from './constants/brand';

export const adminTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: colors.teal, contrastText: colors.white },
    secondary: { main: colors.deepTeal },
    error: { main: colors.error },
    background: { default: colors.page, paper: colors.white },
    text: {
      primary: colors.nightRoad,
      secondary: colors.textSecondary,
    },
    divider: colors.separator,
  },
  typography: {
    fontFamily: '"Nunito", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: {
      fontFamily: '"Carter One", "Nunito", serif',
      fontSize: '2rem',
      fontWeight: 400,
      lineHeight: 1.2,
    },
    h2: {
      fontFamily: '"Nunito", sans-serif',
      fontSize: '1rem',
      fontWeight: 800,
    },
    button: {
      fontFamily: '"Nunito", sans-serif',
      fontWeight: 800,
      textTransform: 'none',
    },
  },
  shape: { borderRadius: 20 },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 20,
          boxShadow:
            '0 1px 2px rgba(23,37,42,0.06), 0 10px 28px rgba(23,37,42,0.07)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 999 },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 700 },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 800,
          fontSize: '0.7rem',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: colors.textSecondary,
        },
        root: {
          borderColor: colors.separator,
        },
      },
    },
  },
});