import { View } from 'react-native';
import { router } from 'expo-router';
import { nameOf, useStore } from '@/lib/store';
import { makeStyles, space, useTheme } from '@/theme';
import { LogOut } from './LogOut';
import { Button, Card, T } from './ui';

export function AccountCard() {
  const { colors } = useTheme();
  const styles = useStyles();
  const account = useStore((s) => s.account);
  const name = useStore(nameOf);

  if (!account) return null;
  if (account.expired) {
    return (
      <Card style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <T variant="heading">Log in again</T>
          <T color={colors.muted}>
            Your login for {account.email} ran out. Everything is still on this phone and will back up once you log in.
          </T>
        </View>
        <Button title="Log in" onPress={() => router.push('/account?mode=login')} />
      </Card>
    );
  }

  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  return (
    <Card style={{ gap: space.lg }}>
      <View style={styles.identity}>
        <View style={styles.avatar}><T variant="heading" color={colors.onFill}>{initials}</T></View>
        <View style={{ flex: 1 }}>
          <T variant="heading" numberOfLines={1}>{name}</T>
          <T color={colors.muted} numberOfLines={1}>{account.email}</T>
        </View>
      </View>
      <LogOut bg={colors.bg} />
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
}));
