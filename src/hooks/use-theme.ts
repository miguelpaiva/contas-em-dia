import { useFinance } from '@/context/FinanceContext';

export function useTheme() {
  const { theme } = useFinance();
  return {
    ...theme,
    backgroundElement: theme.surfaceSubtle,
    backgroundSelected: theme.primarySoft,
  };
}
