import { CalendarDays, Crown, History, Puzzle, Swords, Target, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { css } from 'styled-system/css';
import { Box, Container, HStack } from 'styled-system/jsx';
import { hstack } from 'styled-system/patterns';
import { SideNav, type NavItem } from './components/SideNav';
import { Snow } from './components/Snow';
import { Alert, Button, Toaster } from './components/ui';
import { DailyPage } from './pages/DailyPage';
import { GamePage } from './pages/GamePage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { MistakesPage } from './pages/MistakesPage';
import { OnlinePage } from './pages/OnlinePage';
import { PlayPage } from './pages/PlayPage';
import { PuzzlePage } from './pages/PuzzlePage';
import { SettingsPage } from './pages/SettingsPage';
import { getAccessKey, getProfile, type Profile } from './lib/profile';
import { useRoute } from './lib/router';
import { flushUnsent, unsentCount } from './lib/unsent';

function NavLink({ href, active, icon, children }: { href: string; active: boolean; icon: React.ReactNode; children: string }) {
  return (
    <Button asChild variant={active ? 'subtle' : 'plain'} size="sm" color={active ? 'fg.default' : 'fg.muted'}>
      <a href={href} aria-label={children} title={children} aria-current={active ? 'page' : undefined}>
        {icon}
        <Box as="span" display={{ base: 'none', lg: 'inline' }}>
          {children}
        </Box>
      </a>
    </Button>
  );
}

/**
 * Variáveis de layout: altura do cabeçalho e largura do menu lateral. O tabuleiro (GameLayout)
 * usa as duas para crescer no espaço que sobra. Nas telas de jogo, no desktop, o cabeçalho vira menu lateral.
 */
const LAYOUT = {
  normal: css({ '--header-h': '57px', '--sidenav-w': '0px' }),
  // Valores literais: o Panda gera o CSS na compilação e não enxerga constantes importadas.
  game: css({ '--header-h': { base: '57px', lg: '0px' }, '--sidenav-w': { base: '0px', lg: '220px' } }),
};

export function App() {
  const route = useRoute();
  const [profile, setProfile] = useState<Profile | null>(getProfile);
  const [notice, setNotice] = useState('');

  // Partidas que não conseguiram ser enviadas antes (API fora do ar) vão agora.
  useEffect(() => {
    if (!unsentCount()) return;
    flushUnsent().then((n) => n && setNotice(`${n} partida(s) guardada(s) foram enviadas para análise.`));
  }, []);

  const [section, id] = route.path;
  let page: React.ReactNode;
  if (!profile) page = <SettingsPage profile={null} onSaved={setProfile} />;
  else if (section === 'play') page = <PlayPage key={window.location.hash} route={route} profile={profile} />;
  else if (section === 'game' && id) page = <GamePage key={id} id={id} profile={profile} ply={Number(route.query.get('ply')) || undefined} />;
  else if (section === 'online' && id) page = <OnlinePage key={id} gameId={id} profile={profile} />;
  else if (section === 'puzzles') page = <PuzzlePage key={id ?? 'next'} profile={profile} route={route} />;
  else if (section === 'daily') page = <DailyPage profile={profile} />;
  else if (section === 'mistakes') page = <MistakesPage profile={profile} />;
  else if (section === 'history') page = <HistoryPage profile={profile} />;
  else if (section === 'settings') page = <SettingsPage profile={profile} onSaved={setProfile} />;
  else page = <HomePage profile={profile} />;

  // Telas de tabuleiro: partida (bot/local), online, problemas e análise.
  const gameMode = !!profile && (section === 'play' || section === 'online' || section === 'puzzles' || section === 'mistakes' || section === 'daily' || (section === 'game' && !!id));
  // "Meus erros" usa as partidas salvas: só aparece para quem tem a chave (a API também exige).
  const hasKey = !!getAccessKey();
  const navItems: NavItem[] = [
    { href: '#/', label: 'Jogar', icon: <Swords size={20} />, active: !section || section === 'play' || section === 'online' },
    { href: '#/puzzles', label: 'Problemas', icon: <Puzzle size={20} />, active: section === 'puzzles' },
    { href: '#/daily', label: 'Desafio diário', icon: <CalendarDays size={20} />, active: section === 'daily' },
    ...(hasKey ? [{ href: '#/mistakes', label: 'Meus erros', icon: <Target size={20} />, active: section === 'mistakes' }] : []),
    { href: '#/history', label: 'Partidas', icon: <History size={20} />, active: section === 'history' || section === 'game' },
    { href: '#/settings', label: profile?.name ?? 'Perfil', icon: <UserRound size={20} />, active: section === 'settings' },
  ];

  return (
    <div className={gameMode ? LAYOUT.game : LAYOUT.normal}>
      {gameMode && <SideNav items={navItems} />}
      <Box as="header" className="glass-surface glass-blur" borderBottomWidth="1px" bg="gray.2" position="sticky" top="0" zIndex="sticky" hideFrom={gameMode ? 'lg' : undefined}>
        <Container maxW="8xl" px={{ base: '3', md: '6' }}>
          <HStack h="14" justify="space-between">
            <a href="#/" aria-label="faelchess" className={hstack({ gap: '2', fontWeight: 'bold', textStyle: 'lg', letterSpacing: 'tight' })}>
              <Box color="jade.9" display="flex">
                <Crown size={20} />
              </Box>
              <Box as="span" display={{ base: 'none', sm: 'inline' }}>
                faelchess
              </Box>
            </a>
            <HStack as="nav" gap="1">
              <NavLink href="#/" active={!section || section === 'play' || section === 'online'} icon={<Swords />}>
                Jogar
              </NavLink>
              <NavLink href="#/puzzles" active={section === 'puzzles'} icon={<Puzzle />}>
                Problemas
              </NavLink>
              <NavLink href="#/daily" active={section === 'daily'} icon={<CalendarDays />}>
                Desafio
              </NavLink>
              {hasKey && (
                <NavLink href="#/mistakes" active={section === 'mistakes'} icon={<Target />}>
                  Meus erros
                </NavLink>
              )}
              <NavLink href="#/history" active={section === 'history' || section === 'game'} icon={<History />}>
                Partidas
              </NavLink>
              <NavLink href="#/settings" active={section === 'settings'} icon={<UserRound />}>
                {profile?.name ?? 'Perfil'}
              </NavLink>
            </HStack>
          </HStack>
        </Container>
      </Box>
      {notice && (
        <Container maxW="8xl" pt="4" px={{ base: '3', md: '6' }}>
          <Alert.Root colorPalette="jade" variant="subtle" onClick={() => setNotice('')} cursor="pointer">
            <Alert.Content>
              <Alert.Description>{notice}</Alert.Description>
            </Alert.Content>
          </Alert.Root>
        </Container>
      )}
      <Box style={{ marginLeft: 'var(--sidenav-w)' }} transition="margin-left 0.18s ease">
        <Container as="main" className="glass-scope" maxW="8xl" pt={{ base: '3', md: '4' }} pb={{ base: '16', md: '8' }} px={{ base: '3', md: '6' }}>
          {page}
        </Container>
      </Box>
      <Snow />
      <Toaster />
    </div>
  );
}
