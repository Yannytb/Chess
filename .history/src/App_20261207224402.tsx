import { supabase } from './lib/supabase'
import type { User } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess, type Move, type Square as ChessSquare } from 'chess.js'
import './App.css'

type DisplayColor = 'white' | 'black'
type Result = { title: string; detail: string; winner?: DisplayColor }
type View =
  | 'home'
  | 'play-menu'
  | 'bots'
  | 'play'
  | 'play-bot'
  | 'play-coach'
  | 'play-friend'
  | 'learn'
  | 'community'
  | 'teams'
  | 'profile'
  | 'leaderboard'
  | 'auth'
  | 'admin'
  | 'account-settings'
type FooterPanel = 'rules' | 'privacy' | 'legal' | 'cookiePolicy' | 'help' | 'chat' | null

type Bot = {
  id: string
  name: string
  title: string
  elo: number
  level: string
  description: string
  color: string
  icon: string
}

type MoveInsight = {
  label: string
  delta: number
  suggestion: string
}

type Lesson = {
  id: number
  title: string
  category: string
  duration: string
  level: string
  description: string
  goal: string
  fen: string
  expectedMoves: string[]
  steps: string[]
  xp: number
}

type Stats = {
  elo: number
  wins: number
  losses: number
  draws: number
  lessonXp: number
  lessonProgress: number
}

type DailyQuest = {
  id: string
  title: string
  description: string
  target: string
  reward: 'xp' | 'hint'
  rewardValue: number
  completed: boolean
  date: string
}

type TeamMember = {
  name: string
  role: 'Capitaine' | 'Membre'
  elo: number
}

type Team = {
  id: string
  name: string
  logo: string
  slogan: string
  maxMembers: number
  access: 'public' | 'private'
  conditions: string
  members: TeamMember[]
  createdAt: string
}

const adminStats = {
  totalUsers: 0,
  totalTeams: 0,
  totalGames: 0,
  totalXPEarned: 0,
}

const lessons: Lesson[] = [
  {
    id: 1,
    title: 'Fourchette de cavalier',
    category: 'TACTIQUE',
    duration: '8 min',
    level: 'Débutant',
    description: 'Gagnez une tour en attaquant simultanément le roi et une pièce lourde.',
    goal: 'Trouvez Cxc7+ : capturez la tour avec échec.',
    fen: '4k3/2r5/8/3N4/8/8/8/4K3 w - - 0 1',
    expectedMoves: ['Nxc7+'],
    steps: [
      'Identifiez la tour et le roi comme cibles.',
      'Calculez les cases en L du cavalier.',
      'Jouez Cxc7+.',
      'La fourchette gagne la tour au prochain coup.',
    ],
    xp: 100,
  },
  {
    id: 2,
    title: 'Clouage absolu',
    category: 'TACTIQUE',
    duration: '9 min',
    level: 'Débutant',
    description: 'Profitez d’une pièce immobilisée devant le roi adverse.',
    goal: 'Capturez le cavalier cloué avec Txe7+.',
    fen: '4k3/4n3/8/8/8/8/8/4R1K1 w - - 0 1',
    expectedMoves: ['Rxe7+'],
    steps: [
      'Repérez l’alignement tour-cavalier-roi.',
      'Le cavalier ne peut pas quitter la colonne e.',
      'Jouez Txe7+.',
      'Le clouage devient un gain concret.',
    ],
    xp: 100,
  },
  {
    id: 3,
    title: 'Échec intermédiaire',
    category: 'CALCUL',
    duration: '11 min',
    level: 'Intermédiaire',
    description: 'Intercalez un échec avant de reprendre du matériel.',
    goal: 'Jouez Dh5+ pour forcer le roi à répondre.',
    fen: '4k3/8/8/8/4Q3/8/8/4K3 w - - 0 1',
    expectedMoves: ['Qh5+'],
    steps: [
      'Cherchez d’abord les échecs disponibles.',
      'Un échec intermédiaire impose la réponse adverse.',
      'Jouez Dh5+.',
      'Ne capturez jamais automatiquement sans vérifier les échecs.',
    ],
    xp: 150,
  },
  {
    id: 4,
    title: 'Roque et sécurité',
    category: 'OUVERTURE',
    duration: '10 min',
    level: 'Débutant',
    description: 'Mettez votre roi à l’abri avant de lancer l’attaque.',
    goal: 'Effectuez le petit roque : O-O.',
    fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
    expectedMoves: ['O-O'],
    steps: [
      'Le roque déplace le roi et la tour en un seul coup.',
      'Vérifiez que les cases traversées sont sûres.',
      'Jouez O-O.',
      'Un roi en sécurité permet de développer l’attaque.',
    ],
    xp: 100,
  },
  {
    id: 5,
    title: 'Opposition des rois',
    category: 'FINALE',
    duration: '12 min',
    level: 'Intermédiaire',
    description: 'Prenez l’opposition pour forcer le roi adverse à reculer.',
    goal: 'Jouez Rf3 et gardez l’opposition.',
    fen: '8/8/8/3k4/8/4K3/4P3/8 w - - 0 1',
    expectedMoves: ['Kf3'],
    steps: [
      'Les rois se font face avec une case entre eux.',
      'Votre roi doit contrôler la case de promotion.',
      'Jouez Rf3.',
      'L’opposition décide souvent de la finale.',
    ],
    xp: 150,
  },
  {
    id: 6,
    title: 'Mat en un',
    category: 'MAT',
    duration: '7 min',
    level: 'Débutant',
    description: 'Reconnaissez une case de mat et terminez la partie immédiatement.',
    goal: 'Jouez Dh7# pour mater le roi noir.',
    fen: '6k1/4Q3/6K1/8/8/8/8/8 w - - 0 1',
    expectedMoves: ['Qh7#'],
    steps: [
      'Cherchez les cases protégées par votre roi.',
      'La dame peut donner échec au contact.',
      'Jouez Dh7#.',
      'Vérifiez toujours les cases de fuite après un échec.',
    ],
    xp: 100,
  },
  {
    id: 7,
    title: 'Défense active',
    category: 'DÉFENSE',
    duration: '10 min',
    level: 'Intermédiaire',
    description: 'Répondez à une menace en créant une contre-attaque immédiate.',
    goal: 'Jouez Cg5 et attaquez la dame blanche.',
    fen: '4k3/8/4n3/8/8/8/4Q3/4K3 b - - 0 1',
    expectedMoves: ['Ng5'],
    steps: [
      'Votre roi est sous pression mais pas en échec.',
      'Cherchez une attaque sur la dame adverse.',
      'Jouez Cg5.',
      'Une défense active gagne un tempo.',
    ],
    xp: 150,
  },
  {
    id: 8,
    title: 'Pion passé',
    category: 'STRATÉGIE',
    duration: '13 min',
    level: 'Intermédiaire',
    description: 'Créez un pion passé soutenu avant la course à la promotion.',
    goal: 'Jouez d6 et avancez le pion passé.',
    fen: '4k3/8/8/3P4/8/8/8/4K3 w - - 0 1',
    expectedMoves: ['d6'],
    steps: [
      'Un pion passé n’a plus de pion adverse devant lui.',
      'Avancez-le quand le roi adverse est éloigné.',
      'Jouez d6.',
      'Le pion passé devient votre plan de victoire.',
    ],
    xp: 150,
  },
  {
    id: 9,
    title: 'Échange de fous',
    category: 'TACTIQUE',
    duration: '8 min',
    level: 'Débutant',
    description: 'Avantagez-vous en échangeant un mauvais fou.',
    goal: 'Jouez Fxb5 pour obtenir un avantage matériel.',
    fen: 'r1bqkb1/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/R1BQKB1 w KQkq 0 1',
    expectedMoves: ['Fxb5'],
    steps: [
      'Identifiez le fou de case claire faible.',
      'Calculez l’échange et ses conséquences.',
      'Jouez Fxb5.',
      'Vous obtenez un fou de case sombre contre un fou de case claire adverse.',
    ],
    xp: 120,
  },
  {
    id: 10,
    title: 'Sacrifice de pion',
    category: 'CALCUL',
    duration: '10 min',
    level: 'Intermédiaire',
    description: 'Sacrifiez un pion pour obtenir un meilleur développement.',
    goal: 'Jouez Pf4 pour ouvrir la case f5.',
    fen: 'r1bqkb1/pppp1ppp/2n2n2/4p3/2PP4/5N2/PPPP1PPP/R1BQKB1 w KQkq 0 1',
    expectedMoves: ['Pf4'],
    steps: [
      'Recherchez les coups qui ouvrent des lignes.',
      'Évaluez si le sacrifice en vaut la peine.',
      'Jouez Pf4 et développez votre fou.',
      'Un pion sacrifié peut mener à un avantage positionnel.',
    ],
    xp: 130,
  },
  {
    id: 11,
    title: 'Contrôle du centre',
    category: 'STRATÉGIE',
    duration: '9 min',
    level: 'Intermédiaire',
    description: 'Occupez les cases centrales pour gagner de l’espace.',
    goal: 'Jouez e4 et contrôlez le centre.',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq 0 1',
    expectedMoves: ['e4'],
    steps: [
      'Identifiez les cases centrales (d4, e4, d5, e5).',
      'Jouez e4 pour contrôler le centre.',
      'Développez vos pièces vers le centre.',
      'Le contrôle du centre donne de l’espace et de la mobilité.',
    ],
    xp: 110,
  },
  {
    id: 12,
    title: 'Roi en sécurité',
    category: 'FINALE',
    duration: '8 min',
    level: 'Débutant',
    description: 'Gardez votre roi à l’abri pendant l’attaque.',
    goal: 'Effectuez le petit roque : O-O.',
    fen: 'r3k2r/1bqkb1r/pppp1ppp/8/8/8/PPPP1PPP/R3KB1R w KQkq - 0 1',
    expectedMoves: ['O-O'],
    steps: [
      'Vérifiez que le roque est légal.',
      'Assurez-vous que le roi traverse des cases sûres.',
      'Jouez O-O et connectez vos tours.',
      'Un roi roqué est à l’abri des attaques précoces.',
    ],
    xp: 110,
  },
]

const glyphs: Record<'w' | 'b', Record<string, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

const bots: Bot[] = [
  {
    id: 'rookie',
    name: 'Lina',
    title: 'La curieuse',
    elo: 650,
    level: 'Débutant',
    description: 'Joue tranquillement et laisse le temps de construire ses idées.',
    color: 'mint',
    icon: '♙',
  },
  {
    id: 'tactician',
    name: 'Milo',
    title: 'Le tacticien',
    elo: 950,
    level: 'Facile',
    description: 'Repère les coups simples et adore les petites fourchettes.',
    color: 'sky',
    icon: '♞',
  },
  {
    id: 'strategist',
    name: 'Sofia',
    title: 'La stratège',
    elo: 1250,
    level: 'Intermédiaire',
    description: 'Construit une position solide avant de lancer son attaque.',
    color: 'gold',
    icon: '♗',
  },
  {
    id: 'blitzer',
    name: 'Nox',
    title: 'Le sprinteur',
    elo: 1550,
    level: 'Difficile',
    description: 'Joue vite, met la pression et punit les pièces mal placées.',
    color: 'coral',
    icon: '♜',
  },
  {
    id: 'master',
    name: 'Atlas',
    title: 'Le grand maître',
    elo: 1900,
    level: 'Maître',
    description: 'Calcule profondément et ne donne aucune case gratuitement.',
    color: 'navy',
    icon: '♛',
  },
  {
    id: 'capablanca',
    name: 'Capablanca',
    title: 'La machine à jouer',
    elo: 2200,
    level: 'Expert',
    description: 'Joue avec une simplicité déconcertante. Ses finales sont parfaites.',
    color: 'emerald',
    icon: '♔',
  },
  {
    id: 'alekhine',
    name: 'Alékhine',
    title: 'L’artiste de l’attaque',
    elo: 2300,
    level: 'Expert',
    description: 'Maître des combinaisons complexes et des sacrifices positionnels.',
    color: 'amber',
    icon: '♕',
  },
  {
    id: 'botvinnik',
    name: 'Botvinnik',
    title: 'Le patriarche soviétique',
    elo: 2350,
    level: 'Maître',
    description: 'Approche scientifique, préparation profonde, technique implacable.',
    color: 'red',
    icon: '♖',
  },
  {
    id: 'tal',
    name: 'Tal',
    title: 'Le magicien de Riga',
    elo: 2400,
    level: 'Maître',
    description: 'Sacrifices spectaculaires, intuition magique, roi en marche.',
    color: 'purple',
    icon: '♘',
  },
  {
    id: 'fischer',
    name: 'Fischer',
    title: 'Le génie solitaire',
    elo: 2500,
    level: 'Grand Maître',
    description: 'Précision chirurgicale, volonté de fer, 20 victoires d’affilée.',
    color: 'indigo',
    icon: '♗',
  },
  {
    id: 'karparov',
    name: 'Kasparov',
    title: 'Le monstre d’échecs',
    elo: 2600,
    level: 'Grand Maître',
    description: 'Énergie inépuisable, calcul profond, domination totale pendant 20 ans.',
    color: 'orange',
    icon: '♖',
  },
  {
    id: 'carlsen',
    name: 'Carlsen',
    title: 'Le champion universel',
    elo: 2700,
    level: 'Légende',
    description: 'Compréhension positionnelle ultime, endurance surhumaine, zéro faiblesse.',
    color: 'gold',
    icon: '♔',
  },
]

const storageKey = 'checkmate-studio-player-v2'
const teamsStorageKey = 'checkmate-studio-teams-v1'

type PersistedPlayer = {
  stats: Stats
  completedLessons: number[]
  hintCredits: number
  isAuthenticated: boolean
  lastLogin: string | null
  version: string
  avatarInitials?: string
  name?: string
  username?: string
  joinDate?: string
  country?: string
  badges?: number[]
  totalAchievements?: number
  notifications?: boolean
  darkMode?: boolean
}

function loadPlayer(): PersistedPlayer {
  const fallback: PersistedPlayer = {
    stats: {
      elo: 1200,
      wins: 0,
      losses: 0,
      draws: 0,
      lessonXp: 0,
      lessonProgress: 0,
    },
    completedLessons: [],
    hintCredits: 3,
    isAuthenticated: false,
    lastLogin: null,
    version: '2.0.0',
    notifications: true,
    darkMode: false,
  }

  try {
    const saved = window.localStorage.getItem(storageKey)
    if (saved) {
      const parsed = JSON.parse(saved) as PersistedPlayer
      const lessonProgress = parsed.stats?.lessonXp
        ? Math.round(((parsed.stats.lessonXp % 500) / 500) * 100)
        : 0

      return {
        ...fallback,
        ...parsed,
        version: '2.0.0',
        lastLogin: parsed.lastLogin || null,
        stats: {
          ...fallback.stats,
          ...parsed.stats,
          lessonProgress,
        },
      }
    }
    return fallback
  } catch {
    return fallback
  }
}

function displayColor(color: 'w' | 'b'): DisplayColor {
  return color === 'w' ? 'white' : 'black'
}

function formatTime(time: number) {
  return `${Math.floor(time / 60)
    .toString()
    .padStart(2, '0')}:${(time % 60).toString().padStart(2, '0')}`
}

function sendWelcomeEmail(email: string) {
  const lastEmailKey = 'last-welcome-email'
  const lastEmail = window.localStorage.getItem(lastEmailKey)
  if (!lastEmail || Date.now() - Number.parseInt(lastEmail, 10) > 24 * 60 * 60 * 1000) {
    console.log(`Welcome email sent to: ${email}`)
    window.localStorage.setItem(lastEmailKey, Date.now().toString())
  }
}

function generateDailyQuests(): DailyQuest[] {
  const today = new Date().toISOString().slice(0, 10)
  const questTemplates: Array<{
    title: string
    description: string
    target: string
    reward: 'xp' | 'hint'
    rewardValue: number
  }> = [
    { title: 'Play a game', description: 'Play 1 game of chess', target: 'play', reward: 'xp', rewardValue: 50 },
    { title: 'Solve a puzzle', description: 'Complete 1 lesson puzzle', target: 'lesson', reward: 'xp', rewardValue: 100 },
    { title: 'Win with white', description: 'Win a game playing white', target: 'win-white', reward: 'xp', rewardValue: 75 },
    { title: 'Get a hint', description: 'Use 1 hint in a lesson', target: 'hint', reward: 'hint', rewardValue: 1 },
    { title: 'Draw a game', description: 'Draw a game', target: 'draw', reward: 'xp', rewardValue: 25 },
  ]

  const shuffled = [...questTemplates].sort(() => 0.5 - Math.random())
  return shuffled.slice(0, 3).map((template, index) => ({
    id: `daily-${index}`,
    title: template.title,
    description: template.description,
    target: template.target,
    reward: template.reward,
    rewardValue: template.rewardValue,
    completed: false,
    date: today,
  }))
}

function App() {
  const player = useMemo(loadPlayer, [])

  const [authUser, setAuthUser] = useState<User | null>(null)
  const [profileUsername, setProfileUsername] = useState<string>(player.name || 'Gaelle M.')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authUsername, setAuthUsername] = useState('')
  const [authLoading, setAuthLoading] = useState(false)

  const currentPlayerName = authUser ? profileUsername : player.name || 'Gaelle M.'
  const playerInitials = currentPlayerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'GM'

  const [chess, setChess] = useState(() => new Chess())
  const [fen, setFen] = useState(() => chess.fen())
  const [selected, setSelected] = useState<ChessSquare | null>(null)
  const [history, setHistory] = useState<Move[]>([])
  const [whiteTime, setWhiteTime] = useState(9 * 60 + 42)
  const [blackTime, setBlackTime] = useState(9 * 60 + 58)
  const [result, setResult] = useState<Result | null>(null)
  const [drawOffer, setDrawOffer] = useState(false)
  const [copied, setCopied] = useState(false)
  const [activeView, setActiveView] = useState<View>('home')
  const [friendSearch, setFriendSearch] = useState('')
  const [chatMessage, setChatMessage] = useState('')
  const [chatLog, setChatLog] = useState(['Bonne partie !'])
  const [stats, setStats] = useState<Stats>(player.stats)
  const [lessonId, setLessonId] = useState(1)
  const [lessonStep, setLessonStep] = useState(0)
  const [completedLessons, setCompletedLessons] = useState<number[]>(player.completedLessons)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [isAuthenticated, setIsAuthenticated] = useState(player.isAuthenticated)
  const [lastLogin, setLastLogin] = useState<string | null>(player.lastLogin || null)
  const [notice, setNotice] = useState('')

  const showNotice = useCallback((message: string, duration = 6000) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), duration)
  }, [])

  const loadUserProfile = useCallback(async (user: User) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('username, elo, wins, losses, draws, lesson_xp, completed_lessons')
      .eq('id', user.id)
      .single()

    if (error || !data) {
      const fallbackName =
        (user.user_metadata?.username as string | undefined) ||
        user.email?.split('@')[0] ||
        'Joueur'
      setProfileUsername(fallbackName)
      return
    }

    setProfileUsername(data.username)
    const xp = data.lesson_xp ?? 0
    setStats({
      elo: data.elo ?? 1200,
      wins: data.wins ?? 0,
      losses: data.losses ?? 0,
      draws: data.draws ?? 0,
      lessonXp: xp,
      lessonProgress: Math.min(100, Math.round(((xp % 500) / 500) * 100)),
    })
    setCompletedLessons(data.completed_lessons ?? [])
  }, [])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      const sessionUser = data.session?.user ?? null
      setAuthUser(sessionUser)
      setIsAuthenticated(Boolean(sessionUser))
      if (sessionUser) {
        setLastLogin(new Date().toISOString())
        void loadUserProfile(sessionUser)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user ?? null
      setAuthUser(sessionUser)
      setIsAuthenticated(Boolean(sessionUser))
      if (sessionUser) {
        setLastLogin(new Date().toISOString())
        void loadUserProfile(sessionUser)
      } else {
        setProfileUsername('Gaelle M.')
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadUserProfile])

  useEffect(() => {
    if (!authUser) return

    const timer = window.setTimeout(() => {
      void supabase
        .from('profiles')
        .update({
          elo: stats.elo,
          wins: stats.wins,
          losses: stats.losses,
          draws: stats.draws,
          lesson_xp: stats.lessonXp,
          completed_lessons: completedLessons,
        })
        .eq('id', authUser.id)
    }, 400)

    return () => window.clearTimeout(timer)
  }, [authUser, stats, completedLessons])

  async function handleAuthSubmit() {
    if (!authEmail.trim() || !authPassword.trim()) {
      showNotice('Veuillez renseigner l’adresse e-mail et le mot de passe.')
      return
    }

    setAuthLoading(true)
    try {
      if (authMode === 'signup') {
        const cleanUsername = authUsername.trim() || authEmail.trim().split('@')[0]
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: {
            data: { username: cleanUsername },
          },
        })

        if (error) {
          showNotice(error.message)
          return
        }

        sendWelcomeEmail(authEmail.trim())

        if (data.session?.user) {
          setAuthUser(data.session.user)
          setIsAuthenticated(true)
          setProfileUsername(cleanUsername)
          setAuthPassword('')
          setActiveView('profile')
          showNotice('Compte créé et connecté avec succès.')
        } else {
          setAuthPassword('')
          showNotice('Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse.')
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        })

        if (error) {
          showNotice(error.message)
          return
        }

        if (data.user) {
          setAuthUser(data.user)
          setIsAuthenticated(true)
          setAuthPassword('')
          await loadUserProfile(data.user)
          setActiveView('profile')
          showNotice('Connexion réussie.')
        }
      }
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    setAuthUser(null)
    setIsAuthenticated(false)
    setLastLogin(null)
    setActiveView('home')
    showNotice('Vous êtes déconnecté.')
  }

  const [leaderboardMode, setLeaderboardMode] = useState<'elo' | 'lessons'>('elo')
  const [lessonChess, setLessonChess] = useState(() => new Chess(lessons[0].fen))
  const [lessonFen, setLessonFen] = useState(() => lessonChess.fen())
  const [lessonSelected, setLessonSelected] = useState<ChessSquare | null>(null)
  const [lessonFeedback, setLessonFeedback] = useState(
    'Sélectionnez une pièce blanche puis jouez le coup demandé.',
  )
  const [lessonSolved, setLessonSolved] = useState(false)
  const [hintCredits, setHintCredits] = useState(player.hintCredits)
  const [lessonHints, setLessonHints] = useState<string[]>([])
  const [socket, setSocket] = useState<WebSocket | null>(null)
  const [realtimeStatus, setRealtimeStatus] = useState<'offline' | 'connecting' | 'online'>('offline')
  const [gameRoomId] = useState<string | null>(null)
  const [footerPanel, setFooterPanel] = useState<FooterPanel>(null)
  const [selectedBot, setSelectedBot] = useState<Bot | null>(null)
  const [botThinking, setBotThinking] = useState(false)
  const [botMessage, setBotMessage] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [reviewIndex, setReviewIndex] = useState(-1)

  const [dailyQuests, setDailyQuests] = useState<DailyQuest[]>([])
  const [teams, setTeams] = useState<Team[]>(() => {
    try {
      const saved = window.localStorage.getItem(teamsStorageKey)
      return saved ? (JSON.parse(saved) as Team[]) : []
    } catch {
      return []
    }
  })
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
  const [teamFilter, setTeamFilter] = useState<'all' | 'public' | 'mine'>('all')

  useEffect(() => {
    window.localStorage.setItem(teamsStorageKey, JSON.stringify(teams))
  }, [teams])

  useEffect(() => {
    const lastQuestDate = window.localStorage.getItem('last-daily-quest-date')
    const today = new Date().toISOString().slice(0, 10)

    if (lastQuestDate !== today) {
      const newQuests = generateDailyQuests()
      setDailyQuests(newQuests)
      window.localStorage.setItem('last-daily-quest-date', today)
      window.localStorage.setItem('daily-quests', JSON.stringify(newQuests))
    } else {
      const savedQuests = window.localStorage.getItem('daily-quests')
      if (savedQuests) {
        try {
          setDailyQuests(JSON.parse(savedQuests) as DailyQuest[])
        } catch {
          setDailyQuests([])
        }
      }
    }
  }, [])

  const [showCreateTeam, setShowCreateTeam] = useState(false)
  const [newTeam, setNewTeam] = useState<{
    name: string
    logo: string
    slogan: string
    maxMembers: number
    access: 'public' | 'private'
    conditions: string
  }>({
    name: '',
    logo: '♟',
    slogan: '',
    maxMembers: 8,
    access: 'public',
    conditions: '',
  })

  function handleCreateTeam() {
    if (!newTeam.name.trim()) {
      showNotice('Veuillez saisir un nom d’équipe.')
      return
    }

    const team: Team = {
      id: `team-${Date.now()}`,
      name: newTeam.name.trim(),
      logo: newTeam.logo,
      slogan: newTeam.slogan.trim() || 'Ensemble sur l’échiquier.',
      maxMembers: Math.max(2, Math.min(50, newTeam.maxMembers)),
      access: newTeam.access,
      conditions: newTeam.conditions.trim(),
      members: [
        {
          name: currentPlayerName,
          role: 'Capitaine',
          elo: stats.elo,
        },
      ],
      createdAt: new Date().toISOString(),
    }

    setTeams((current) => [team, ...current])
    setSelectedTeamId(team.id)
    setShowCreateTeam(false)
    setNewTeam({
      name: '',
      logo: '♟',
      slogan: '',
      maxMembers: 8,
      access: 'public',
      conditions: '',
    })
    showNotice(`Équipe « ${team.name} » créée.`)
  }

  function handleCloseCreateTeam() {
    setShowCreateTeam(false)
    setNewTeam({
      name: '',
      logo: '♟',
      slogan: '',
      maxMembers: 8,
      access: 'public',
      conditions: '',
    })
  }

  function handleToggleMembership(teamId: string) {
    setTeams((current) =>
      current.map((team) => {
        if (team.id !== teamId) return team

        const isMember = team.members.some((member) => member.name === currentPlayerName)
        if (isMember) {
          const remaining = team.members.filter((member) => member.name !== currentPlayerName)
          showNotice(`Vous avez quitté « ${team.name} ».`)
          return { ...team, members: remaining }
        }

        if (team.members.length >= team.maxMembers) {
          showNotice('Cette équipe est complète.')
          return team
        }

        showNotice(`Vous avez rejoint « ${team.name} ».`)
        return {
          ...team,
          members: [
            ...team.members,
            { name: currentPlayerName, role: 'Membre', elo: stats.elo },
          ],
        }
      }),
    )
  }

  function getTeamRating(team: Team) {
    if (team.members.length === 0) return 0
    const total = team.members.reduce((sum, member) => sum + member.elo, 0)
    return Math.round(total / team.members.length)
  }

  useEffect(() => {
    const hintQuest = dailyQuests.find((q) => q.target === 'hint' && !q.completed)
    if (hintQuest) {
      console.log('Hint quest active:', hintQuest.id)
    }
  }, [dailyQuests])

  const [cookieConsentGiven, setCookieConsentGiven] = useState(false)
  const [showCookieBanner, setShowCookieBanner] = useState(true)
  const [showCookieModal, setShowCookieModal] = useState(false)

  const [showPrivacyModal, setShowPrivacyModal] = useState(false)
  const [showLegalModal, setShowLegalModal] = useState(false)
  const [showCookiePolicyModal, setShowCookiePolicyModal] = useState(false)

  const [boardTheme] = useState('classic')
  const [pieceSet] = useState('standard')

  const currentLevel = Math.floor(stats.lessonXp / 500)
  const currentLevelStart = currentLevel * 500
  const levelProgress = Math.min(100, Math.round(((stats.lessonXp - currentLevelStart) / 500) * 100))

  useEffect(() => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        stats: {
          elo: stats.elo,
          wins: stats.wins,
          losses: stats.losses,
          draws: stats.draws,
          lessonXp: stats.lessonXp,
          lessonProgress: stats.lessonProgress,
        },
        completedLessons,
        hintCredits,
        isAuthenticated,
        lastLogin,
        version: '2.0.0',
      }),
    )
  }, [stats, completedLessons, hintCredits, isAuthenticated, lastLogin])

  useEffect(() => {
    const consent = window.localStorage.getItem('cookie-consent')
    if (consent !== null) {
      setCookieConsentGiven(true)
      setShowCookieBanner(false)
    }
  }, [])

  useEffect(() => {
    const gameViews: View[] = ['play', 'play-menu', 'play-bot', 'play-coach', 'play-friend']
    if (gameViews.includes(activeView)) {
      setLastLogin(new Date().toISOString())
    }
  }, [activeView])

  useEffect(() => {
    const gameViews: View[] = ['play', 'play-bot', 'play-coach', 'play-friend']

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (gameViews.includes(activeView) && result === null) {
        event.preventDefault()
        event.returnValue = ''
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [activeView, result])

  const finish = useCallback((resultToSet: Result) => {
    setResult(resultToSet)
    setSelected(null)
    setDrawOffer(false)

    const won = resultToSet.winner === 'white'
    if (won) {
      setHintCredits((credits) => credits + 3)
    }

    setStats((current) => {
      if (!resultToSet.winner && resultToSet.title !== 'Abandon') {
        return {
          ...current,
          draws: current.draws + 1,
        }
      }

      return {
        ...current,
        elo: Math.max(400, current.elo + (won ? 18 : -12)),
        wins: current.wins + (won ? 1 : 0),
        losses: current.losses + (won ? 0 : 1),
      }
    })
  }, [])

  useEffect(() => {
    setRealtimeStatus('connecting')
    const connection = new WebSocket('ws://localhost:8787')

    connection.onopen = () => {
      setRealtimeStatus('online')
      connection.send(JSON.stringify({ type: 'identify', name: currentPlayerName }))
      connection.send(JSON.stringify({ type: 'join-room', roomId: 'lobby' }))
    }

    connection.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as {
          type: string
          from?: string
          text?: string
          status?: string
          roomId?: string
          color?: 'w' | 'b'
          fen?: string
          move?: { from: string; to: string; promotion?: string }
          san?: string
          turn?: 'w' | 'b'
          whiteTime?: number
          blackTime?: number
          check?: boolean
          checkmate?: boolean
          winner?: 'w' | 'b'
          reason?: string
        }

        if (message.type === 'chat' && message.text) {
          setChatLog((current) => [...current, `${message.from ?? 'Joueur'} : ${message.text}`])
        }

        if (message.type === 'challenge-status' && message.status === 'sent') {
          showNotice('Défi envoyé en temps réel.')
        }

        if (message.type === 'challenge') {
          showNotice(`Nouveau défi de ${message.from ?? 'un joueur'}.`)
        }

        if (message.type === 'game-created' || message.type === 'game-joined') {
          if (message.fen) setFen(message.fen)
          if (message.whiteTime !== undefined) setWhiteTime(message.whiteTime)
          if (message.blackTime !== undefined) setBlackTime(message.blackTime)
          const game = new Chess(message.fen)
          setChess(game)
          setHistory(game.history({ verbose: true }))
          setSelected(null)
          setResult(null)
          setDrawOffer(false)
          setReviewing(false)
          setReviewIndex(-1)
        }

        if (message.type === 'game-start' && message.fen) {
          setFen(message.fen)
          const game = new Chess(message.fen)
          setChess(game)
          setHistory(game.history({ verbose: true }))
        }

        if (message.type === 'game-move' && message.fen) {
          const game = new Chess(message.fen)
          setChess(game)
          setFen(message.fen)
          setHistory(game.history({ verbose: true }))
          setSelected(null)
          if (message.whiteTime !== undefined) setWhiteTime(message.whiteTime)
          if (message.blackTime !== undefined) setBlackTime(message.blackTime)
        }

        if (message.type === 'time-update') {
          if (message.whiteTime !== undefined) setWhiteTime(message.whiteTime)
          if (message.blackTime !== undefined) setBlackTime(message.blackTime)
        }

        if (message.type === 'game-end') {
          if (message.fen) {
            const game = new Chess(message.fen)
            setChess(game)
            setFen(message.fen)
            setHistory(game.history({ verbose: true }))
          }
          if (message.winner) {
            finish({
              title: message.reason || 'Partie terminée',
              detail: message.reason || 'Partie terminée',
              winner: message.winner === 'w' ? 'white' : 'black',
            })
          } else {
            finish({
              title: message.reason || 'Nulle',
              detail: message.reason || 'Nulle',
            })
          }
        }

        if (message.type === 'draw-offered') {
          setDrawOffer(true)
        }
      } catch {
        // Ignore malformed realtime messages.
      }
    }

    connection.onclose = () => setRealtimeStatus('offline')
    connection.onerror = () => setRealtimeStatus('offline')

    setSocket(connection)
    return () => connection.close()
  }, [finish, showNotice, currentPlayerName])

  const turn = chess.turn()
  const board = chess.board()

  const moves = useMemo(
    () =>
      history.reduce<Move[][]>((rows, move, index) => {
        if (index % 2 === 0) rows.push([move])
        else rows[rows.length - 1].push(move)
        return rows
      }, []),
    [history],
  )

  const legalTargets = useMemo(() => {
    void fen
    return selected ? chess.moves({ square: selected, verbose: true }).map((move) => move.to) : []
  }, [selected, fen, chess])

  const reviewChess = useMemo(() => {
    const replay = new Chess()
    history.slice(0, reviewIndex + 1).forEach((move) => {
      replay.move({ from: move.from, to: move.to, promotion: move.promotion })
    })
    return replay
  }, [history, reviewIndex])

  const reviewBoard = reviewing ? reviewChess.board() : board
  const reviewMove = reviewIndex >= 0 ? history[reviewIndex] : null

  const positionEvaluation = useMemo(() => {
    void fen
    const values: Record<string, number> = { p: 1, n: 3, b: 3.25, r: 5, q: 9, k: 0 }
    let score = 0
    chess
      .board()
      .flat()
      .forEach((piece) => {
        if (piece) {
          score += (piece.color === 'w' ? 1 : -1) * values[piece.type]
        }
      })

    const whiteChance = Math.max(8, Math.min(92, Math.round(50 + score * 5)))
    return {
      white: whiteChance,
      black: 100 - whiteChance,
      leader: whiteChance >= 50 ? 'Vous' : selectedBot?.name ?? 'Bot',
    }
  }, [fen, chess, selectedBot])

  function insightForMove(move: Move, index: number): MoveInsight {
    const replay = new Chess()
    history.slice(0, index).forEach((previous) => {
      replay.move({ from: previous.from, to: previous.to, promotion: previous.promotion })
    })

    const alternatives = replay
      .moves({ verbose: true })
      .filter((candidate) => candidate.from === move.from)
      .map((candidate) => candidate.san)

    if (move.san.includes('#')) {
      return { label: 'Coup décisif', delta: 12, suggestion: 'Échec et mat : la finition est parfaite.' }
    }
    if (move.san.includes('+') || move.captured) {
      return { label: 'Très bon coup', delta: 6, suggestion: 'Cette action crée une menace concrète.' }
    }
    if (alternatives.length > 1) {
      return {
        label: 'Coup perfectible',
        delta: -3,
        suggestion: `À comparer avec ${alternatives.find((candidate) => candidate !== move.san) ?? alternatives[0]}.`,
      }
    }
    return { label: 'Coup solide', delta: 2, suggestion: 'Le coup développe le plan sans perte immédiate.' }
  }

  function gameResult(): Result | null {
    const currentTurn = chess.turn()
    if (chess.isCheckmate()) {
      return {
        title: 'Échec et mat',
        detail: `Victoire des ${currentTurn === 'w' ? 'noirs' : 'blancs'} : le roi ne peut plus échapper à l’attaque.`,
        winner: displayColor(currentTurn === 'w' ? 'b' : 'w'),
      }
    }
    if (chess.isStalemate()) {
      return { title: 'Pat', detail: 'Aucun coup légal, mais le roi n’est pas en échec.' }
    }
    if (chess.isInsufficientMaterial()) {
      return { title: 'Matériel insuffisant', detail: 'Il n’y a pas assez de pièces pour mater l’adversaire.' }
    }
    if (chess.isThreefoldRepetition()) {
      return { title: 'Triple répétition', detail: 'La même position s’est répétée trois fois.' }
    }
    if (chess.isDrawByFiftyMoves()) {
      return {
        title: 'Règle des 50 coups',
        detail: 'Aucun pion n’a bougé et aucune capture n’a eu lieu pendant 50 coups.',
      }
    }
    return null
  }

  const hasMatingMaterial = useCallback(
    (color: 'w' | 'b') => {
      const pieces = chess
        .board()
        .flat()
        .filter((piece) => piece?.color === color && piece.type !== 'k')
        .map((piece) => piece!.type)

      if (pieces.some((piece) => piece === 'q' || piece === 'r' || piece === 'p')) return true
      if (pieces.filter((piece) => piece === 'b').length >= 2) return true
      if (pieces.includes('b') && pieces.includes('n')) return true
      return pieces.filter((piece) => piece === 'n').length >= 3
    },
    [chess],
  )

  useEffect(() => {
    if (result) return

    const timer = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteTime((time) => {
          if (time <= 1) {
            finish(
              hasMatingMaterial('b')
                ? {
                    title: 'Temps écoulé',
                    detail: 'Victoire des noirs : le temps des blancs est arrivé à zéro.',
                    winner: 'black',
                  }
                : { title: 'Temps écoulé', detail: 'Matériel insuffisant : la partie est nulle.' },
            )
            return 0
          }
          return time - 1
        })
      } else {
        setBlackTime((time) => {
          if (time <= 1) {
            finish(
              hasMatingMaterial('w')
                ? {
                    title: 'Temps écoulé',
                    detail: 'Victoire des blancs : le temps des noirs est arrivé à zéro.',
                    winner: 'white',
                  }
                : { title: 'Temps écoulé', detail: 'Matériel insuffisant : la partie est nulle.' },
            )
            return 0
          }
          return time - 1
        })
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [turn, result, chess, finish, hasMatingMaterial])

  useEffect(() => {
    if (!selectedBot || result || reviewing || chess.turn() !== 'b' || botThinking) {
      return
    }

    setBotThinking(true)
    setBotMessage('Réfléchit…')
    const levelDelay = Math.max(450, 1450 - Math.round(selectedBot.elo / 2))

    const timer = window.setTimeout(() => {
      const legalMoves = chess.moves({ verbose: true })
      if (!legalMoves.length) {
        setBotThinking(false)
        setBotMessage('')
        return
      }

      const mayResign = history.length >= 10 && Math.random() < Math.max(0.001, 0.006 - selectedBot.elo / 500000)
      if (mayResign) {
        setBotMessage('Abandonne la partie')
        setBotThinking(false)
        finish({
          title: 'Abandon',
          detail: `Victoire : ${selectedBot.name} a abandonné la partie.`,
          winner: 'white',
        })
        return
      }

      const makesError = Math.random() < Math.max(0.06, 0.28 - selectedBot.elo / 10000)
      const capture = legalMoves.find((move) => move.captured)
      const check = legalMoves.find((move) => move.san.includes('+'))
      const botMove = makesError
        ? legalMoves[Math.floor(Math.random() * legalMoves.length)]
        : check ?? capture ?? legalMoves[Math.floor(Math.random() * legalMoves.length)]

      if (makesError) {
        setBotMessage('Hésite…')
      }

      chess.move({ from: botMove.from, to: botMove.to, promotion: botMove.promotion })
      setFen(chess.fen())
      setHistory(chess.history({ verbose: true }))
      setBotThinking(false)
      window.setTimeout(() => setBotMessage(''), 900)

      const finished = gameResult()
      if (finished) {
        finish(finished)
      }
    }, levelDelay)

    return () => window.clearTimeout(timer)
  }, [turn, fen, selectedBot, result, reviewing, chess, botThinking, history.length, finish])

  function handleSquare(square: ChessSquare) {
    if (result || reviewing || botThinking || (selectedBot && turn === 'b')) {
      return
    }

    const piece = chess.get(square)
    if (!selected) {
      if (piece?.color === turn) setSelected(square)
      return
    }
    if (selected === square) return setSelected(null)
    if (piece?.color === turn) return setSelected(square)
    if (!legalTargets.includes(square)) return setSelected(null)

    const moveData = { from: selected, to: square, promotion: 'q' as const }
    try {
      chess.move(moveData)
      setFen(chess.fen())
      setHistory(chess.history({ verbose: true }))
      setSelected(null)

      if (gameRoomId && socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'game-move', move: moveData }))
      }

      const finished = gameResult()
      if (finished) {
        finish(finished)
      }
    } catch {
      setSelected(null)
    }
  }

  function newGame() {
    const next = new Chess()
    setChess(next)
    setFen(next.fen())
    setHistory([])
    setSelected(null)
    setResult(null)
    setDrawOffer(false)
    setBotThinking(false)
    setBotMessage('')
    setReviewing(false)
    setReviewIndex(-1)
    setWhiteTime(9 * 60 + 42)
    setBlackTime(9 * 60 + 58)
  }

  function resign() {
    if (!result) {
      finish({
        title: 'Abandon',
        detail: `Victoire des ${turn === 'w' ? 'noirs' : 'blancs'} : ${turn === 'w' ? 'les blancs' : 'les noirs'} ont abandonné.`,
        winner: displayColor(turn === 'w' ? 'b' : 'w'),
      })
    }
  }

  function drawByConsent() {
    if (result) return
    if (drawOffer) {
      finish({
        title: 'Nulle par consentement mutuel',
        detail: 'Les deux joueurs ont accepté de partager le point.',
      })
    } else {
      setDrawOffer(true)
    }
  }

  async function copyInvite() {
    await navigator.clipboard?.writeText('https://chessroom.local/invite/8KQ4-PLM2')
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  type AnalysisResult = {
    moveIndex: number
    move: Move
    classification: 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
    evalBefore: number
    evalAfter: number
    bestMoveSan?: string
  }

  function evaluatePosition(targetChess: Chess): number {
    const values: Record<string, number> = { p: 1, n: 3, b: 3.25, r: 5, q: 9, k: 0 }
    let score = 0
    targetChess
      .board()
      .flat()
      .forEach((piece) => {
        if (piece) score += (piece.color === 'w' ? 1 : -1) * values[piece.type]
      })
    if (targetChess.isCheck()) score += targetChess.turn() === 'w' ? 0.5 : -0.5
    if (targetChess.isCheckmate()) score += targetChess.turn() === 'w' ? -100 : 100
    return score / 10
  }

  function analyzeGame(): AnalysisResult[] {
    const analysis: AnalysisResult[] = []
    const evalChess = new Chess()

    history.forEach((move, index) => {
      const evalBefore = evaluatePosition(evalChess)
      evalChess.move({ from: move.from, to: move.to, promotion: move.promotion })
      const evalAfter = evaluatePosition(evalChess)

      const legalMoves = evalChess.moves({ verbose: true })
      let bestMoveSan = ''
      let bestEval = -Infinity

      legalMoves.forEach((legalMove) => {
        const testChess = new Chess(evalChess.fen())
        testChess.move(legalMove)
        const testEval = evaluatePosition(testChess)
        if (testEval > bestEval) {
          bestEval = testEval
          bestMoveSan = legalMove.san
        }
      })

      const evalDiff = Math.abs(evalAfter - evalBefore)
      let classification: AnalysisResult['classification'] = 'good'
      if (evalDiff < 0.1) classification = 'best'
      else if (evalDiff < 0.3) classification = 'excellent'
      else if (evalDiff < 0.5) classification = 'good'
      else if (evalDiff < 1.0) classification = 'inaccuracy'
      else if (evalDiff < 2.0) classification = 'mistake'
      else classification = 'blunder'

      analysis.push({ moveIndex: index, move, classification, evalBefore, evalAfter, bestMoveSan })
    })

    return analysis
  }

  function saveGameAsVideo() {
    const replay = new Chess()
    const gameRecord = {
      date: new Date().toISOString(),
      white: selectedBot ? selectedBot.name : 'Joueur 1',
      black: 'Vous',
      result: result?.title || 'En cours',
      winner: result?.winner || null,
      moves: history.map((move, index) => {
        replay.move({ from: move.from, to: move.to, promotion: move.promotion })
        return {
          moveNumber: Math.floor(index / 2) + 1,
          whiteMove: index % 2 === 0 ? move.san : null,
          blackMove: index % 2 === 1 ? move.san : null,
          fen: replay.fen(),
          timestamp: index * 30000,
        }
      }),
      initialTime: 10 * 60 * 1000,
      timeControl: '10+0',
    }

    const blob = new Blob([JSON.stringify(gameRecord, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chess-game-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
    showNotice('Partie sauvegardée avec succès !')
  }

  function sendChatMessage() {
    if (!chatMessage.trim()) return
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'chat', text: chatMessage.trim() }))
    } else {
      setChatLog((messages) => [...messages, chatMessage.trim()])
    }
    setChatMessage('')
  }

  function startLesson(id: number) {
    setLessonId(id)
    setLessonStep(0)
    const next = new Chess(lessons.find((item) => item.id === id)!.fen)
    setLessonChess(next)
    setLessonFen(next.fen())
    setLessonSelected(null)
    setLessonFeedback('Sélectionnez une pièce blanche puis jouez le coup demandé.')
    setLessonSolved(false)
    setLessonHints([])
    setActiveView('learn')
  }

  function startCoachGame() {
    const randomBot = bots[Math.floor(Math.random() * bots.length)]
    setSelectedBot(randomBot)
    setActiveView('play')
    showNotice(`Partie d’entraînement lancée contre ${randomBot.name} (${randomBot.title}).`)
  }

  function useHint() {
    const lesson = lessons.find((item) => item.id === lessonId)!
    if (hintCredits <= 0 || lessonHints.length >= 3 || lessonSolved) return

    const hints = [
      'Indice 1 : cherchez une pièce blanche qui peut atteindre une case proche du roi ou d’une pièce importante.',
      `Indice 2 : la case de destination est ${lesson.expectedMoves[0].slice(-2)}.`,
      `Indice 3 : le coup précis est ${lesson.expectedMoves[0]}. Il réalise l’objectif : ${lesson.goal.toLowerCase()}`,
    ]

    const nextHint = hints[lessonHints.length]
    setLessonHints((current) => [...current, nextHint])
    setHintCredits((credits) => credits - 1)
    setLessonFeedback(nextHint)
  }

  function handleLessonSquare(square: ChessSquare) {
    const piece = lessonChess.get(square)
    if (!lessonSelected) {
      if (piece?.color === lessonChess.turn()) setLessonSelected(square)
      return
    }
    if (lessonSelected === square) return setLessonSelected(null)
    if (piece?.color === lessonChess.turn()) return setLessonSelected(square)

    try {
      const move = lessonChess.move({ from: lessonSelected, to: square, promotion: 'q' })
      const lesson = lessons.find((item) => item.id === lessonId)!
      setLessonSelected(null)

      if (move.san === lesson.expectedMoves[0]) {
        setLessonFeedback('Excellent. Objectif atteint, passez à l’étape suivante.')
        setLessonSolved(true)
      } else {
        lessonChess.undo()
        setLessonFeedback(`Ce coup est légal, mais l’objectif demande ${lesson.expectedMoves[0]}.`)
      }
      setLessonFen(lessonChess.fen())
    } catch {
      setLessonSelected(null)
      setLessonFeedback('Ce déplacement est impossible dans cette position.')
    }
  }

  function nextLessonStep() {
    const lesson = lessons.find((item) => item.id === lessonId)!
    if (!lessonSolved) {
      setLessonFeedback('Jouez d’abord le coup cible sur l’échiquier pour valider cet objectif.')
      return
    }

    if (lessonStep < lesson.steps.length - 1) {
      setLessonStep((step) => step + 1)
      setLessonSolved(false)
      const next = new Chess(lesson.fen)
      setLessonChess(next)
      setLessonFen(next.fen())
      setLessonFeedback('Nouvel objectif : sélectionnez une pièce blanche puis jouez le coup demandé.')
    } else if (!completedLessons.includes(lesson.id)) {
      setCompletedLessons((current) => [...current, lesson.id])
      setStats((current) => ({
        ...current,
        lessonXp: current.lessonXp + lesson.xp,
        lessonProgress: Math.min(100, Math.round((((current.lessonXp + lesson.xp) % 500) / 500) * 100)),
      }))
      showNotice('Leçon terminée, progression enregistrée !')
    }
  }

  function renderLessonBoard() {
    return (
      <div className="lesson-board-wrap">
        <div className="lesson-board-label">EXERCICE SANS CHRONO</div>

        <div className="hint-toolbar">
          <span>
            Indices disponibles : <b>{hintCredits}</b>
          </span>

          <button
            type="button"
            className="hint-button"
            onClick={useHint}
            disabled={hintCredits === 0 || lessonHints.length === 3 || lessonSolved}
          >
            💡 Obtenir un indice
          </button>
        </div>

        {lessonHints.length > 0 && (
          <div className="hint-list">
            {lessonHints.map((hint, index) => (
              <p key={`${hint}-${index}`}>
                <b>{index + 1}</b>
                {hint}
              </p>
            ))}
          </div>
        )}

        <div
          className={`lesson-board theme-${boardTheme} ${lessonSolved ? 'lesson-board-solved' : ''}`}
          key={lessonFen}
        >
          {lessonChess.board().map((line, row) =>
            line.map((piece, col) => {
              const square = `${files[col]}${8 - row}` as ChessSquare
              const isSelected = lessonSelected === square

              return (
                <button
                  type="button"
                  key={square}
                  className={`lesson-square ${(row + col) % 2 ? 'dark' : 'light'} ${isSelected ? 'selected' : ''}`}
                  aria-label={square}
                  onClick={() => handleLessonSquare(square)}
                >
                  {piece && (
                    <span className={`piece ${piece.color === 'w' ? 'white' : 'black'} piece-set-${pieceSet}`}>
                      {glyphs[piece.color][piece.type]}
                    </span>
                  )}
                </button>
              )
            }),
          )}
        </div>

        {lessonSolved && (
          <div className="lesson-success">
            <span className="success-check">✓</span>
            <div>
              <strong>Objectif réussi</strong>
              <small>Très bon coup. Vous pouvez continuer.</small>
            </div>
          </div>
        )}

        <div className="lesson-board-footer">
          <span>{lessonChess.turn() === 'w' ? 'Blancs' : 'Noirs'} au trait</span>
          <span>Sans limite de temps</span>
        </div>
      </div>
    )
  }

  function renderHome() {
    return (
      <section className="home-page">
        <div className="home-hero">
          <div className="home-copy">
            <div className="hub-kicker">CHECKMATE / STUDIO</div>

            <h1>
              Chaque coup
              <br />
              <em>compte.</em>
            </h1>

            <p>Jouez, apprenez et progressez dans un espace d’échecs pensé pour votre rythme.</p>

            <div className="home-actions">
              <button className="yellow-button" onClick={() => setActiveView('play')}>
                Jouer maintenant ↗
              </button>

              <button className="home-secondary" onClick={() => setActiveView('learn')}>
                Voir les leçons
              </button>
            </div>

            <div className="home-proof">
              <span>
                <strong>{stats.elo}</strong>
                Elo actuel
              </span>

              <span>
                <strong>Niv. {currentLevel}</strong>
                {stats.lessonXp} XP
              </span>

              <span>
                <strong>{hintCredits}</strong>
                indices
              </span>
            </div>
          </div>

          <div className="home-board-art">
            <div className="art-glow" />

            <div className="art-board">
              {[
                '♜', '♞', '♝', '♛', '♚', '♝', '♞', '♜',
                '♟', '', '', '♟', '', '♟', '♟', '♟',
                '', '', '♞', '', '', '♙', '', '',
                '♙', '', '♙', '♙', '♙', '♙', '', '',
                '♕', '', '♙', '', '', '♙', '', '',
                '♙', '♙', '♙', '♙', '♖', '♘', '♗', '',
                '♔', '♗', '♘', '♖',
              ].map((piece, index) => (
                <span className={(Math.floor(index / 8) + index) % 2 ? 'art-dark' : 'art-light'} key={index}>
                  {piece}
                </span>
              ))}
            </div>

            <div className="art-caption">
              <span>PARTIE RAPIDE</span>
              <b>10 : 00</b>
              <small>Votre prochain coup vous attend.</small>
            </div>
          </div>
        </div>

        <div className="home-section-heading">
          <div>
            <div className="hub-kicker">CHOISIR SON RYTHME</div>
            <h2>Un échiquier qui évolue avec vous.</h2>
          </div>

          <button className="text-link" onClick={() => setActiveView('learn')}>
            Explorer l’académie ↗
          </button>
        </div>

        <div className="home-mode-grid">
          <button className="home-mode mode-play" onClick={() => setActiveView('play')}>
            <span>♞</span>
            <small>01 · PARTIE CLASSÉE</small>
            <h3>Jouer en ligne</h3>
            <p>Affrontez un adversaire et faites évoluer votre Elo.</p>
          </button>

          <button className="home-mode mode-learn" onClick={() => setActiveView('learn')}>
            <span>✦</span>
            <small>02 · ACADÉMIE</small>
            <h3>Apprendre</h3>
            <p>Des positions guidées, des objectifs précis, sans chrono.</p>
          </button>

          <button className="home-mode mode-community" onClick={() => setActiveView('community')}>
            <span>◈</span>
            <small>03 · COMMUNAUTÉ</small>
            <h3>Rejoindre le cercle</h3>
            <p>Défiez vos amis et partagez vos meilleures idées.</p>
          </button>
        </div>
      </section>
    )
  }

  function renderFooterPanel() {
    if (!footerPanel) return null

    const content = {
      rules: {
        label: 'RÈGLES DU JEU',
        title: 'Jouez avec les mêmes règles, partout.',
        text: 'Checkmate / Studio utilise les règles officielles des échecs : coups légaux, roque, prise en passant, promotion, échec et mat, pat et nulles.',
      },
      privacy: {
        label: 'CONFIDENTIALITÉ',
        title: 'Vos parties restent les vôtres.',
        text: 'Vos préférences et votre progression sont synchronisées avec votre compte Supabase et conservées localement.',
      },
      legal: {
        label: 'MENTION LÉGALE',
        title: 'Mentions légales',
        text: 'Checkmate / Studio est une application web d’échecs à but éducatif et récréatif.',
      },
      cookiePolicy: {
        label: 'POLITIQUE DE COOKIES',
        title: 'Politique de cookies',
        text: 'Checkmate / Studio utilise des cookies essentiels pour mémoriser votre session, votre progression et vos préférences de jeu.',
      },
      help: {
        label: 'CENTRE D’AIDE',
        title: 'Besoin d’un repère ?',
        text: 'Commencez par Jouer pour une partie rapide, Leçons pour les exercices guidés, ou Communauté pour retrouver vos amis et envoyer un défi.',
      },
      chat: {
        label: 'CHAT',
        title: 'Chat général',
        text: 'Le chat est disponible dans la section Communauté. Les messages sont échangés en temps réel avec les autres joueurs en ligne.',
      },
    }[footerPanel]

    return (
      <div className="footer-modal-backdrop" role="presentation" onClick={() => setFooterPanel(null)}>
        <section
          className="footer-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-panel-title"
          onClick={(event) => event.stopPropagation()}
        >
          <button className="modal-close" aria-label="Fermer" onClick={() => setFooterPanel(null)}>
            ×
          </button>
          <span className="hub-kicker">{content.label}</span>
          <h2 id="footer-panel-title">{content.title}</h2>
          <p>{content.text}</p>
          <button className="yellow-button" onClick={() => setFooterPanel(null)}>
            Compris
          </button>
        </section>
      </div>
    )
  }

  function renderPlayMenu() {
    const options = [
      ['⚡', 'Jouer en ligne', 'Trouvez un adversaire de votre niveau.', 'Rapide · Classé', 'play-online'],
      ['🤖', 'Jouer contre un bot', 'Défiez une personnalité adaptée à votre niveau.', 'Facile à maître', 'play-bot'],
      ['♟', 'Jouer avec l’entraîneur', 'Analysez vos décisions et apprenez en jouant.', 'Partie guidée', 'play-coach'],
      ['♞', 'Jouer avec un ami', 'Invitez un ami dans une partie privée.', 'Lien d’invitation', 'play-friend'],
      ['🏆', 'Tournois', 'Rejoignez une compétition et grimpez au classement.', 'Bientôt disponible', 'play-tournament'],
      ['◈', 'Variantes d’échecs', 'Explorez de nouvelles façons de jouer.', 'Bientôt disponible', 'play-variant'],
    ]

    return (
      <section className="play-menu-page">
        <div className="play-menu-heading">
          <div>
            <div className="hub-kicker">ESPACE DE JEU</div>
            <h1>Comment voulez-vous jouer ?</h1>
            <p>Choisissez votre rythme, votre adversaire et votre façon de progresser.</p>
          </div>

          <div className="play-menu-elo">
            <span>VOTRE ELO</span>
            <strong>{stats.elo}</strong>
            <small>+18 après une victoire</small>
          </div>
        </div>

        <div className="play-options">
          {options.map(([icon, title, description, meta, kind]) => (
            <button
              className={`play-option ${kind}`}
              key={title}
              onClick={() =>
                kind === 'play-online'
                  ? setActiveView('play')
                  : kind === 'play-bot'
                  ? setActiveView('bots')
                  : kind === 'play-coach'
                  ? startCoachGame()
                  : kind === 'play-friend'
                  ? setActiveView('community')
                  : showNotice(`${title} sera bientôt disponible dans Checkmate / Studio.`)
              }
            >
              <span className="play-option-icon">{icon}</span>
              <span className="play-option-copy">
                <b>{title}</b>
                <small>{description}</small>
              </span>
              <span className="play-option-meta">{meta}</span>
              <span className="play-option-arrow">↗</span>
            </button>
          ))}
        </div>

        <button className="back-link" onClick={() => setActiveView('home')}>
          ← Retour à l’accueil
        </button>
      </section>
    )
  }

  function renderBots() {
    return (
      <section className="bots-page">
        <div className="bots-heading">
          <div>
            <div className="hub-kicker">ADVERSAIRES IA</div>
            <h1>Choisissez votre bot.</h1>
            <p>Chaque personnalité a son niveau, son rythme et sa façon de jouer.</p>
          </div>

          <div className="bot-rating">
            <span>VOTRE ELO</span>
            <strong>{stats.elo}</strong>
            <small>Choisissez un défi à votre portée.</small>
          </div>
        </div>

        <div className="bot-filter">
          <span>{bots.length} adversaires disponibles</span>
          <div>
            <button className="filter-chip active">Tous</button>
            <button className="filter-chip">Débutant</button>
            <button className="filter-chip">Intermédiaire</button>
            <button className="filter-chip">Avancé</button>
          </div>
        </div>

        <div className="bot-grid">
          {bots.map((bot) => (
            <article className={`bot-card ${bot.color}`} key={bot.id}>
              <div className="bot-card-top">
                <div className="bot-avatar">{bot.icon}</div>
                <span className="bot-online">● Disponible</span>
              </div>

              <h2>{bot.name}</h2>
              <span className="bot-title">{bot.title}</span>
              <p>{bot.description}</p>

              <div className="bot-meta">
                <span>
                  <b>{bot.elo}</b> Elo
                </span>
                <span>{bot.level}</span>
              </div>

              <button
                className="yellow-button bot-start"
                onClick={() => {
                  setSelectedBot(bot)
                  setActiveView('play')
                  showNotice(`Partie lancée contre ${bot.name}.`)
                }}
              >
                Jouer contre {bot.name} ↗
              </button>
            </article>
          ))}
        </div>

        <button className="back-link" onClick={() => setActiveView('play-menu')}>
          ← Retour aux modes de jeu
        </button>
      </section>
    )
  }

  function renderHub() {
    if (activeView === 'play-menu') return renderPlayMenu()
    if (activeView === 'bots') return renderBots()

    if (activeView === 'auth') {
      return (
        <section className="auth-page">
          <div className="auth-mark">♞</div>
          <div className="hub-kicker">CHECKMATE / STUDIO</div>
          <h1>
            {authMode === 'signup'
              ? 'Votre prochaine partie commence ici.'
              : 'Bon retour sur l’échiquier.'}
          </h1>
          <p>
            {authMode === 'signup'
              ? 'Créez votre compte pour conserver votre Elo et votre progression.'
              : 'Connectez-vous pour retrouver vos amis, vos leçons et vos parties.'}
          </p>

          <div className="auth-form">
            <input
              placeholder="Adresse e-mail"
              type="email"
              value={authEmail}
              onChange={(event) => setAuthEmail(event.target.value)}
            />
            <input
              placeholder="Mot de passe"
              type="password"
              value={authPassword}
              onChange={(event) => setAuthPassword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void handleAuthSubmit()
                }
              }}
            />
            {authMode === 'signup' && (
              <input
                placeholder="Nom d’utilisateur"
                value={authUsername}
                onChange={(event) => setAuthUsername(event.target.value)}
              />
            )}
          </div>

          <button
            className="yellow-button auth-submit"
            disabled={authLoading}
            onClick={() => void handleAuthSubmit()}
          >
            {authLoading
              ? 'Traitement...'
              : authMode === 'signup'
              ? 'Créer mon compte'
              : 'Se connecter'}{' '}
            ↗
          </button>

          <button
            className="auth-switch"
            onClick={() => setAuthMode(authMode === 'signup' ? 'login' : 'signup')}
          >
            {authMode === 'signup' ? 'J’ai déjà un compte' : 'Créer un nouveau compte'}
          </button>
        </section>
      )
    }

    if (activeView === 'leaderboard') {
      const rows =
        leaderboardMode === 'elo'
          ? [
              ['01', 'Clara N.', '1842', '+32'],
              ['02', 'Idriss B.', '1764', '+18'],
              ['03', 'Maya R.', '1698', '+41'],
              ['04', 'Noé T.', '1588', '+12'],
              ['05', currentPlayerName, String(stats.elo), '+0'],
            ]
          : [
              ['01', 'Clara N.', '96%', '+8'],
              ['02', 'Maya R.', '88%', '+6'],
              ['03', 'Idriss B.', '74%', '+4'],
              ['04', currentPlayerName, `${stats.lessonProgress}%`, '+2'],
              ['05', 'Noé T.', '39%', '+3'],
            ]

      return (
        <section className="hub-page">
          <div className="hub-heading">
            <div>
              <div className="hub-kicker">CLASSEMENTS</div>
              <h1>
                {leaderboardMode === 'elo'
                  ? 'Les joueurs qui montent.'
                  : 'Les élèves les plus réguliers.'}
              </h1>
              <p>
                {leaderboardMode === 'elo'
                  ? 'Votre Elo évolue après chaque partie classée.'
                  : 'Comparez votre progression dans les tutoriels de l’académie.'}
              </p>
            </div>

            <div className="my-elo">
              <span>{leaderboardMode === 'elo' ? 'VOTRE ELO' : 'VOTRE AVANCEMENT'}</span>
              <strong>{leaderboardMode === 'elo' ? stats.elo : `${stats.lessonProgress}%`}</strong>
              <small>
                {stats.wins} victoires · {completedLessons.length} leçons terminées
              </small>
            </div>
          </div>

          <div className="leaderboard-card">
            <div className="leaderboard-tabs">
              <button
                className={`leader-tab ${leaderboardMode === 'elo' ? 'active' : ''}`}
                onClick={() => setLeaderboardMode('elo')}
              >
                Classement Elo
              </button>

              <button
                className={`leader-tab ${leaderboardMode === 'lessons' ? 'active' : ''}`}
                onClick={() => setLeaderboardMode('lessons')}
              >
                Progression des leçons
              </button>
            </div>

            {rows.map(([rank, name, elo, trend]) => (
              <div
                className={`leader-row ${name === currentPlayerName ? 'current-player' : ''}`}
                key={name}
              >
                <span>{rank}</span>
                <div className="leader-avatar">
                  {name
                    .split(' ')
                    .map((part) => part[0])
                    .join('')}
                </div>
                <strong>{name}</strong>
                <small>{name === currentPlayerName ? 'Vous' : 'France'}</small>
                <b>{elo}</b>
                <em>{trend}</em>
              </div>
            ))}
          </div>
        </section>
      )
    }

    if (activeView === 'profile' || activeView === 'account-settings') {
      const displayHandle = authUser
        ? profileUsername.toLowerCase().replace(/\s+/g, '')
        : player.username || 'gaelle'

      return (
        <section className="hub-page profile-page">
          <div className="hub-kicker">VOTRE ESPACE</div>

          <div className="profile-hero">
            <div className="profile-avatar">{playerInitials}</div>

            <div>
              <h1>{currentPlayerName}</h1>
              <p>
                @{displayHandle} ·{' '}
                {authUser?.email ? authUser.email : `Membre depuis ${player.joinDate || 'septembre 2025'}`}
              </p>

              <div className="profile-tags">
                <span>{authUser ? 'Compte Supabase actif' : 'Mode invité'}</span>
                <span>{player.country || 'France'}</span>
              </div>
            </div>

            <div className="profile-actions">
              {authUser ? (
                <button className="outline-button small" onClick={() => void handleSignOut()}>
                  Se déconnecter
                </button>
              ) : (
                <button className="yellow-button small" onClick={() => setActiveView('auth')}>
                  Connexion / Inscription
                </button>
              )}
            </div>
          </div>

          <div className="profile-grid">
            <article className="feature-card rating-card">
              <span className="card-label">CLASSEMENT RAPIDE</span>
              <strong>{stats.elo}</strong>
              <small>
                {stats.wins} victoires · {stats.losses} défaites
                {stats.draws > 0 ? ` · ${stats.draws} nuls` : ''}
              </small>
            </article>

            <article className="feature-card stats-card">
              <span className="card-label">STATISTIQUES</span>
              <div className="stat-row">
                <strong>{stats.wins + stats.losses + stats.draws}</strong>
                <span>Parties jouées</span>
              </div>
              <div className="stat-row">
                <strong>
                  {Math.round(
                    (stats.wins / Math.max(1, stats.wins + stats.losses + stats.draws)) * 100,
                  )}
                  %
                </strong>
                <span>Taux de victoire</span>
              </div>
              <div className="stat-row">
                <strong>{stats.lessonProgress}%</strong>
                <span>Leçons complétées</span>
              </div>
            </article>
          </div>
        </section>
      )
    }

    if (activeView === 'learn') {
      const lesson = lessons.find((item) => item.id === lessonId)!

      return (
        <section className="hub-page lessons-page">
          <div className="hub-heading">
            <div>
              <div className="hub-kicker">ACADÉMIE · ACCUEIL</div>
              <h1>Progressez à votre rythme.</h1>
              <p>Des leçons courtes, pensées pour vous faire gagner le prochain coup.</p>
            </div>

            <div className="level-ring">
              <strong>{stats.lessonProgress}%</strong>
              <span>niveau {currentLevel}</span>
            </div>
          </div>

          <div className="lesson-layout">
            <div className="lesson-grid">
              {lessons.map((item) => (
                <article
                  className={`lesson-card ${item.id === lessonId ? 'selected-lesson' : ''} ${
                    item.id === 1 ? 'featured-lesson' : ''
                  }`}
                  key={item.id}
                  onClick={() => startLesson(item.id)}
                >
                  <span className="lesson-number">
                    {String(item.id).padStart(2, '0')} ·{' '}
                    {completedLessons.includes(item.id) ? 'TERMINÉE' : item.category}
                  </span>

                  <h2>{item.title}</h2>
                  <p>{item.description}</p>
                  <small>
                    {item.duration} · {item.level} · Sans chrono
                  </small>

                  <button
                    className={item.id === 1 ? 'yellow-button' : 'outline-button'}
                    onClick={(event) => {
                      event.stopPropagation()
                      startLesson(item.id)
                    }}
                  >
                    {completedLessons.includes(item.id)
                      ? 'Revoir'
                      : item.id === lessonId
                      ? 'Continuer'
                      : 'Commencer'}
                  </button>
                </article>
              ))}
            </div>

            <article className="tutorial-card">
              <div className="tutorial-top">
                <span className="lesson-number">
                  TUTORIEL {lesson.id} / {lessons.length}
                </span>
                <span>
                  {lessonStep + 1} / {lesson.steps.length}
                </span>
              </div>

              <h2>{lesson.title}</h2>
              <p className="lesson-goal">
                <b>Objectif :</b> {lesson.goal}
              </p>

              {renderLessonBoard()}

              <div className="tutorial-progress">
                <i style={{ width: `${((lessonStep + 1) / lesson.steps.length) * 100}%` }} />
              </div>

              <div className="tutorial-step">
                <span>{String(lessonStep + 1).padStart(2, '0')}</span>
                <p>
                  {lesson.steps[lessonStep]}
                  <br />
                  <small>{lessonFeedback}</small>
                </p>
              </div>

              <button className="yellow-button" onClick={nextLessonStep}>
                {lessonStep === lesson.steps.length - 1
                  ? completedLessons.includes(lesson.id)
                    ? 'Leçon terminée'
                    : 'Terminer la leçon'
                  : 'Étape suivante ↗'}
              </button>
            </article>
          </div>
        </section>
      )
    }

    if (activeView === 'teams') {
      const visibleTeams = teams.filter((team) => {
        if (teamFilter === 'public') return team.access === 'public'
        if (teamFilter === 'mine') {
          return team.members.some((member) => member.name === currentPlayerName)
        }
        return true
      })

      const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? null

      return (
        <section className="hub-page">
          <div className="hub-heading">
            <div>
              <div className="hub-kicker">COLLECTIF</div>
              <h1>Vos groupes et équipes.</h1>
              <p>Jouez ensemble, partagez vos analyses et préparez le classement par équipe.</p>
            </div>

            {!showCreateTeam && (
              <button className="yellow-button" onClick={() => setShowCreateTeam(true)}>
                + Créer une équipe
              </button>
            )}
          </div>

          {showCreateTeam && (
            <div className="create-team-form">
              <h2>Créer une nouvelle équipe</h2>

              <div className="form-group">
                <label>Nom de l’équipe</label>
                <input
                  type="text"
                  value={newTeam.name}
                  onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })}
                  placeholder="Ex. Les Fous du Roi"
                  required
                />
              </div>

              <div className="form-group">
                <label>Slogan</label>
                <input
                  type="text"
                  value={newTeam.slogan}
                  onChange={(e) => setNewTeam({ ...newTeam, slogan: e.target.value })}
                  placeholder="Slogan de l’équipe"
                />
              </div>

              <div className="form-group">
                <label>Accès</label>
                <select
                  value={newTeam.access}
                  onChange={(e) =>
                    setNewTeam({ ...newTeam, access: e.target.value as 'public' | 'private' })
                  }
                >
                  <option value="public">Public</option>
                  <option value="private">Privé</option>
                </select>
              </div>

              <div className="form-group">
                <label>Conditions d’accès</label>
                <input
                  type="text"
                  value={newTeam.conditions}
                  onChange={(e) => setNewTeam({ ...newTeam, conditions: e.target.value })}
                  placeholder="Ex. 1000 Elo minimum ou ouvert à tous"
                />
              </div>

              <div className="form-group">
                <label>Nombre maximum de membres</label>
                <input
                  type="number"
                  value={newTeam.maxMembers}
                  onChange={(e) =>
                    setNewTeam({
                      ...newTeam,
                      maxMembers: Number.parseInt(e.target.value, 10) || 8,
                    })
                  }
                  min={2}
                  max={50}
                  step={1}
                />
              </div>

              <div className="form-group">
                <label>Logo</label>
                <select
                  value={newTeam.logo}
                  onChange={(e) => setNewTeam({ ...newTeam, logo: e.target.value })}
                >
                  <option value="♟">♟</option>
                  <option value="♞">♞</option>
                  <option value="♝">♝</option>
                  <option value="♛">♛</option>
                  <option value="♚">♚</option>
                </select>
              </div>

              <div className="team-actions">
                <button className="yellow-button" onClick={handleCreateTeam}>
                  Créer l’équipe
                </button>
                <button className="outline-button" onClick={handleCloseCreateTeam}>
                  Annuler
                </button>
              </div>
            </div>
          )}

          <div className="bot-filter">
            <span>{visibleTeams.length} équipe(s) affichée(s)</span>
            <div>
              <button
                className={`filter-chip ${teamFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTeamFilter('all')}
              >
                Toutes
              </button>
              <button
                className={`filter-chip ${teamFilter === 'public' ? 'active' : ''}`}
                onClick={() => setTeamFilter('public')}
              >
                Publiques
              </button>
              <button
                className={`filter-chip ${teamFilter === 'mine' ? 'active' : ''}`}
                onClick={() => setTeamFilter('mine')}
              >
                Mes équipes
              </button>
            </div>
          </div>

          <div className="team-grid">
            {visibleTeams.map((team) => {
              const isMember = team.members.some((member) => member.name === currentPlayerName)
              const isFull = team.members.length >= team.maxMembers

              return (
                <article key={team.id} className="team-card">
                  <div className="team-symbol">{team.logo}</div>
                  <div>
                    <span className="online-status">
                      {team.members.length} / {team.maxMembers} membres · {getTeamRating(team)} Elo moy.
                    </span>
                    <h2>{team.name}</h2>
                    <p>{team.slogan}</p>
                    <small>
                      {team.access === 'public' ? 'Groupe public' : 'Groupe privé'} ·{' '}
                      {team.conditions || 'Ouvert à tous'}
                    </small>
                  </div>
                  <div className="team-actions">
                    <button
                      className={isMember ? 'outline-button' : 'yellow-button'}
                      disabled={!isMember && isFull}
                      onClick={() => handleToggleMembership(team.id)}
                    >
                      {isMember ? 'Quitter' : isFull ? 'Complet' : 'Rejoindre'}
                    </button>
                    <button
                      className="outline-button"
                      onClick={() => setSelectedTeamId(team.id)}
                    >
                      Voir détails
                    </button>
                  </div>
                </article>
              )
            })}

            {visibleTeams.length === 0 && (
              <p className="empty-state">
                Aucune équipe dans ce filtre pour l’instant. Créez-en une pour démarrer !
              </p>
            )}
          </div>

          {selectedTeam && (
            <article className="team-card main-team" style={{ marginTop: '24px' }}>
              <div className="team-symbol">{selectedTeam.logo}</div>
              <div>
                <span className="hub-kicker">DÉTAILS DE L’ÉQUIPE</span>
                <h2>{selectedTeam.name}</h2>
                <p>{selectedTeam.slogan}</p>
                <p>
                  <strong>
                    Membres ({selectedTeam.members.length}/{selectedTeam.maxMembers}) :
                  </strong>{' '}
                  {selectedTeam.members.length > 0
                    ? selectedTeam.members.map((m) => `${m.name} (${m.role})`).join(', ')
                    : 'Aucun membre'}
                </p>
              </div>
              <button className="outline-button" onClick={() => setSelectedTeamId(null)}>
                Fermer
              </button>
            </article>
          )}
        </section>
      )
    }

    if (activeView === 'admin') {
      return (
        <section className="hub-page admin-page">
          <div className="hub-heading">
            <div>
              <div className="hub-kicker">ADMINISTRATION</div>
              <h1>Espace administrateur ChessMate</h1>
              <p>Gestion avancée de l’application.</p>
            </div>
          </div>

          <div className="admin-grid">
            <article className="admin-card">
              <div className="admin-stats">
                <h3>Utilisateurs totaux</h3>
                <strong>{adminStats.totalUsers}</strong>
              </div>
              <div className="admin-stats">
                <h3>Équipes créées</h3>
                <strong>{adminStats.totalTeams}</strong>
              </div>
              <div className="admin-stats">
                <h3>Parties jouées</h3>
                <strong>{adminStats.totalGames}</strong>
              </div>
              <div className="admin-stats">
                <h3>XP total gagné</h3>
                <strong>{adminStats.totalXPEarned}</strong>
              </div>
            </article>

            <article className="admin-card">
              <h3>Actions rapides</h3>
              <button className="yellow-button">Vider la cache locale</button>
              <button className="yellow-button">Réinitialiser tous les stats</button>
              <button className="outline-button">Exporter les données</button>
              <button className="outline-button">Importer les données</button>
            </article>
          </div>
        </section>
      )
    }

    return (
      <section className="hub-page community-page">
        <div className="hub-heading">
          <div>
            <div className="hub-kicker">COMMUNAUTÉ</div>
            <h1>Votre cercle de jeu.</h1>
            <p>Retrouvez vos amis, discutez et trouvez votre prochain adversaire.</p>
          </div>

          <button className="yellow-button">+ Ajouter un ami</button>
        </div>

        <div className="community-grid">
          <article className="community-card friends-card">
            <div className="card-topline">
              <h2>
                Amis <span>12</span>
              </h2>
              <input
                value={friendSearch}
                onChange={(event) => setFriendSearch(event.target.value)}
                placeholder="Rechercher un ami"
              />
            </div>

            {[
              ['AL', 'Alexandre L.', 'En ligne', 'rose', '🎯'],
              ['SC', 'Sarah C.', 'En partie', 'blue', '⚡'],
              ['MK', 'Martin K.', 'Il y a 12 min', 'dark', '💬'],
            ]
              .filter(([name]) => name.includes(friendSearch.toUpperCase()) || !friendSearch)
              .map(([initials, name, status, color, icon]) => (
                <div className="friend-row" key={initials}>
                  <div className={`mini-avatar ${color}`}>
                    {initials}
                    {icon}
                  </div>
                  <div>
                    <strong>{name}</strong>
                    <span>{status}</span>
                  </div>
                  <div className="friend-actions">
                    <button
                      className="challenge-button small"
                      onClick={() => showNotice(`Défi envoyé à ${name}`)}
                    >
                      Défi
                    </button>
                    <button className="chat-button small" onClick={() => setFooterPanel(null)}>
                      Chat
                    </button>
                    <button className="ghost-icon">•••</button>
                  </div>
                </div>
              ))}
          </article>

          <article className="community-card chat-card">
            <div className="card-topline">
              <h2>Chat général</h2>
              <span className="online-status">● 248 en ligne</span>
            </div>

            <div className="chat-feed">
              {chatLog.map((message, index) => (
                <div className="feed-message" key={`${message}-${index}`}>
                  <div className="mini-avatar small cyan">{index % 2 ? playerInitials : 'AL'}</div>
                  <p>
                    <b>{index % 2 ? currentPlayerName : 'Alexandre'}</b>
                    <br />
                    {message}
                  </p>
                  <time>maintenant</time>
                </div>
              ))}
            </div>

            <div className="chat-compose">
              <input
                value={chatMessage}
                onChange={(event) => setChatMessage(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && sendChatMessage()}
                placeholder="Écrire dans le chat..."
              />
              <button onClick={sendChatMessage} className="yellow-button">
                Envoyer
              </button>
            </div>
          </article>
        </div>
      </section>
    )
  }

  return (
    <main
      className="app-shell"
      data-level-progress={levelProgress}
      data-level={currentLevel}
      data-realtime-status={realtimeStatus}
    >
      {notice && <div className="toast-notice">{notice}</div>}

      <header className="topbar">
        <button className="brand brand-button" onClick={() => setActiveView('home')}>
          <span className="brand-mark">♞</span>
          <span>CHECKMATE / STUDIO</span>
        </button>

        <nav>
          <button
            className={`nav-link ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => setActiveView('home')}
          >
            Accueil
          </button>

          <button
            className={`nav-link ${activeView === 'play-menu' || activeView === 'play' ? 'active' : ''}`}
            onClick={() => setActiveView('play-menu')}
          >
            Jouer
          </button>

          <button
            className={`nav-link ${activeView === 'learn' ? 'active' : ''}`}
            onClick={() => setActiveView('learn')}
          >
            Leçons
          </button>

          <button
            className={`nav-link ${activeView === 'community' ? 'active' : ''}`}
            onClick={() => setActiveView('community')}
          >
            Amis & chat
          </button>

          <button
            className={`nav-link ${activeView === 'leaderboard' ? 'active' : ''}`}
            onClick={() => setActiveView('leaderboard')}
          >
            Classement
          </button>

          <button
            className={`nav-link ${activeView === 'teams' ? 'active' : ''}`}
            onClick={() => setActiveView('teams')}
          >
            Groupes
          </button>
        </nav>

        <div className="top-actions">
          <button className="icon-button" aria-label="Messages" onClick={() => setActiveView('community')}>
            ◌
          </button>

          <button className="icon-button" aria-label="Notifications">
            ♧
            <span className="notification-dot" />
          </button>

          <button className="avatar avatar-button" onClick={() => setActiveView('profile')}>
            {playerInitials}
          </button>
        </div>
      </header>

      {activeView === 'home' ? (
        <>
          {renderHome()}

          <section className="home-information">
            <div className="home-info-grid">
              <article className="info-panel daily-challenge">
                <div className="info-panel-top">
                  <span className="hub-kicker">DÉFI DU JOUR</span>
                  <span className="info-status">+25 XP</span>
                </div>

                <h2>Le coup qui change tout.</h2>
                <p>Trouvez le meilleur coup dans une position issue d’une partie de tournoi.</p>

                <div className="challenge-preview">
                  <span>♞</span>
                  <div>
                    <b>Défi tactique</b>
                    <small>Intermédiaire · 3 min</small>
                  </div>
                  <button className="yellow-button" onClick={() => setActiveView('learn')}>
                    Résoudre ↗
                  </button>
                </div>
              </article>

              <article className="info-panel progress-panel">
                <div className="info-panel-top">
                  <span className="hub-kicker">VOTRE PARCOURS</span>
                  <span className="info-status">Niveau {currentLevel}</span>
                </div>

                <h2>Votre prochaine étape.</h2>
                <p>Continuez votre parcours pour débloquer de nouveaux défis.</p>

                <div className="home-progress-line">
                  <i style={{ width: `${levelProgress}%` }} />
                </div>

                <div className="progress-meta">
                  <span>{stats.lessonXp} XP accumulés</span>
                  <b>{levelProgress}%</b>
                </div>

                <button className="text-link" onClick={() => setActiveView('learn')}>
                  Continuer l’académie ↗
                </button>
              </article>

              <article className="info-panel activity-panel">
                <div className="info-panel-top">
                  <span className="hub-kicker">ACTIVITÉ RÉCENTE</span>
                  <button className="text-link" onClick={() => setActiveView('profile')}>
                    Voir le profil
                  </button>
                </div>

                <div className="activity-item">
                  <span className="activity-icon win">✓</span>
                  <div>
                    <b>Victoire classée</b>
                    <small>+18 Elo · il y a 2 h</small>
                  </div>
                  <strong>{stats.elo}</strong>
                </div>

                <div className="activity-item">
                  <span className="activity-icon lesson">✦</span>
                  <div>
                    <b>Leçon terminée</b>
                    <small>Fourchette de cavalier</small>
                  </div>
                  <strong>+100 XP</strong>
                </div>

                <div className="activity-item">
                  <span className="activity-icon friend">◈</span>
                  <div>
                    <b>Alexandre est en ligne</b>
                    <small>Prêt pour une partie</small>
                  </div>
                  <button className="text-link" onClick={() => setActiveView('community')}>
                    Défier
                  </button>
                </div>
              </article>
            </div>

            <div className="home-stats-strip">
              <div>
                <strong>{stats.wins + stats.losses + stats.draws}</strong>
                <span>parties jouées</span>
              </div>

              <div>
                <strong>{completedLessons.length}</strong>
                <span>leçons terminées</span>
              </div>

              <div>
                <strong>{result ? 'En cours' : 'Disponible'}</strong>
                <span>parties et défis</span>
              </div>

              <div>
                <strong>{levelProgress}%</strong>
                <span>à votre rythme</span>
              </div>
            </div>
          </section>
        </>
      ) : activeView === 'play' ? (
        <div className="content">
          <section className="play-area">
            <div className="eyebrow">
              <span className={`live-dot ${result ? 'stopped' : ''}`} />
              {reviewing
                ? `REPLAY · COUP ${Math.max(0, reviewIndex + 1)} / ${history.length}`
                : result
                ? 'PARTIE TERMINÉE'
                : 'PARTIE RAPIDE'}
              <span className="match-id"># 8KQ4-PLM2</span>
            </div>

            <div className="board-frame">
              <div className="player-row opponent">
                <div className="player-info">
                  <div className="mini-avatar rose">
                    {selectedBot ? selectedBot.name.slice(0, 2).toUpperCase() : 'AL'}
                  </div>
                  <div>
                    <strong>{selectedBot ? `${selectedBot.name} · ${selectedBot.title}` : 'Alexandre L.'}</strong>
                    <span>{selectedBot ? `${selectedBot.elo} Elo • Bot IA` : '1204 • Paris, FR'}</span>
                    {selectedBot && botMessage && <small className="bot-thinking">● {botMessage}</small>}
                  </div>
                </div>

                <div className="clock">
                  <span>♟</span>
                  {formatTime(blackTime)}
                </div>
              </div>

              <div className="board-wrap">
                <div
                  className="evaluation-gauge"
                  aria-label={`Chances estimées : ${positionEvaluation.white}% pour les blancs, ${positionEvaluation.black}% pour les noirs`}
                >
                  <span className="gauge-black" style={{ height: `${positionEvaluation.black}%` }} />
                  <span className="gauge-white" style={{ height: `${positionEvaluation.white}%` }} />
                  <b className="gauge-value">{positionEvaluation.white}%</b>
                  <small className="gauge-label">{positionEvaluation.leader}</small>
                </div>

                <div className="rank-labels">
                  {[8, 7, 6, 5, 4, 3, 2, 1].map((rank) => (
                    <span key={rank}>{rank}</span>
                  ))}
                </div>

                <div className={`chessboard theme-${boardTheme}`}>
                  {reviewBoard.map((line, row) =>
                    line.map((piece, col) => {
                      const square = `${files[col]}${8 - row}` as ChessSquare
                      const isSelected = selected === square
                      const isLastMove = reviewMove?.to === square || reviewMove?.from === square
                      const isLegalTarget = legalTargets.includes(square)

                      return (
                        <button
                          type="button"
                          key={square}
                          onClick={() => handleSquare(square)}
                          className={`square ${(row + col) % 2 ? 'dark' : 'light'} ${
                            isSelected ? 'selected' : ''
                          } ${isLastMove ? 'last-move' : ''} ${isLegalTarget ? 'legal-target' : ''}`}
                          aria-label={square}
                        >
                          {piece && (
                            <span className={`piece ${piece.color === 'w' ? 'white' : 'black'} piece-set-${pieceSet}`}>
                              {glyphs[piece.color][piece.type]}
                            </span>
                          )}
                        </button>
                      )
                    }),
                  )}
                </div>

                <div className="file-labels">
                  {files.map((file) => (
                    <span key={file}>{file}</span>
                  ))}
                </div>
              </div>

              <div className="player-row self">
                <div className="player-info">
                  <div className="mini-avatar cyan">{playerInitials}</div>
                  <div>
                    <strong>{currentPlayerName}</strong>
                    <span>
                      {stats.elo} <i>•</i> En ligne
                    </span>
                  </div>
                </div>

                <div className={`clock ${turn === 'w' && !result ? 'active-clock' : ''}`}>
                  <span>♙</span>
                  {formatTime(whiteTime)}
                </div>
              </div>
            </div>

            <div className="board-actions">
              <button className="text-action" onClick={newGame}>
                ↻ <span>Nouvelle partie</span>
              </button>

              <button className="text-action danger-action" onClick={resign} disabled={Boolean(result)}>
                ⚑ <span>Abandonner</span>
              </button>

              <button className="text-action" onClick={drawByConsent} disabled={Boolean(result)}>
                {drawOffer ? '✓' : '½'}{' '}
                <span>{drawOffer ? 'Accepter la nulle' : 'Proposer nulle'}</span>
              </button>
            </div>
          </section>

          <aside className="side-panel">
            <div className="panel-tabs">
              <button className="tab active">Coups</button>
              <button className="tab">
                Discussion <span className="tab-count">2</span>
              </button>
            </div>

            {result && (
              <div className={`result-banner ${result.winner ? 'winner' : 'draw'}`}>
                <strong>{result.title}</strong>
                <p>{result.detail}</p>

                <div className="result-actions">
                  <button
                    onClick={() => {
                      setReviewing(true)
                      setReviewIndex(0)
                    }}
                  >
                    Voir le replay
                  </button>

                  <button className="secondary-result" onClick={saveGameAsVideo}>
                    💾 Sauvegarder vidéo
                  </button>

                  <button className="secondary-result" onClick={newGame}>
                    Rejouer
                  </button>
                </div>
              </div>
            )}

            {reviewing && (
              <div className="review-controls">
                <button aria-label="Premier coup" onClick={() => setReviewIndex(-1)}>
                  ⏮
                </button>
                <button aria-label="Coup précédent" onClick={() => setReviewIndex((index) => Math.max(-1, index - 1))}>
                  ‹
                </button>
                <span>
                  {reviewMove
                    ? `${reviewMove.san} · ${insightForMove(reviewMove, reviewIndex).label}`
                    : 'Position initiale'}
                </span>
                <button
                  aria-label="Coup suivant"
                  onClick={() => setReviewIndex((index) => Math.min(history.length - 1, index + 1))}
                >
                  ›
                </button>
                <button aria-label="Dernier coup" onClick={() => setReviewIndex(history.length - 1)}>
                  ⏭
                </button>
                <button
                  className="analysis-button"
                  onClick={() => {
                    const analysis = analyzeGame()
                    console.log('Analyse de la partie:', analysis)
                    showNotice('Analyse avancée disponible dans la console (F12)')
                  }}
                >
                  📊 Analyse avancée
                </button>
                <button className="close-review" onClick={() => setReviewing(false)}>
                  Fermer
                </button>
              </div>
            )}

            <div className="moves-list">
              {moves.length === 0 ? (
                <div className="empty-moves">
                  <span>♜</span>
                  <strong>La partie commence</strong>
                  <p>À vous de jouer avec les blancs.</p>
                </div>
              ) : (
                moves.map((move, index) => (
                  <div className="move-row" key={`${move[0].san}-${index}`}>
                    <span>{index + 1}.</span>
                    <b>{move[0].san}</b>
                    <b>{move[1]?.san || '…'}</b>
                    {reviewing && (
                      <small>
                        {insightForMove(move[0], index * 2).delta > 0 ? '+' : ''}
                        {insightForMove(move[0], index * 2).delta} Elo
                      </small>
                    )}
                  </div>
                ))
              )}
            </div>

            {reviewing && reviewMove && (
              <div className="move-insight">
                <div>
                  <span className="insight-label">{insightForMove(reviewMove, reviewIndex).label}</span>
                  <strong>
                    {insightForMove(reviewMove, reviewIndex).delta > 0 ? '+' : ''}
                    {insightForMove(reviewMove, reviewIndex).delta} Elo estimé
                  </strong>
                </div>
                <p>{insightForMove(reviewMove, reviewIndex).suggestion}</p>
                <small>Impact pédagogique estimé · moteur d’analyse avancé à venir</small>
              </div>
            )}

            <div className="chat-preview">
              <div className="chat-heading">
                <strong>Salon de partie</strong>
                <span className="online-status">● En ligne</span>
              </div>

              <div className="chat-message">
                <div className="mini-avatar rose small">AL</div>
                <p>
                  <b>Alexandre</b>
                  <br />
                  <span>Bonne partie !</span>
                </p>
                <time>à l’instant</time>
              </div>

              <button className="chat-input">
                Écrire un message...
                <span>↗</span>
              </button>
            </div>

            <div className="invite-card">
              <div className="invite-icon">♞</div>
              <div>
                <strong>Inviter un ami</strong>
                <p>Partagez ce lien pour jouer ensemble.</p>
              </div>
              <button className="copy-button" onClick={copyInvite}>
                {copied ? 'Copié !' : 'Copier'}
              </button>
            </div>
          </aside>
        </div>
      ) : (
        renderHub()
      )}

      <footer>
        <span>© 2026 Checkmate Studio</span>

        <nav className="footer-links" aria-label="Informations">
          <button onClick={() => setFooterPanel('rules')}>Règles du jeu</button>
          <button onClick={() => setFooterPanel('privacy')}>Confidentialité</button>
          <button onClick={() => setFooterPanel('legal')}>Mentions légales</button>
          <button onClick={() => setFooterPanel('cookiePolicy')}>Politique de cookies</button>
          <button onClick={() => setFooterPanel('help')}>Aide</button>
        </nav>

        <span className="connection">
          <i /> Connexion sécurisée
        </span>
      </footer>

      {renderFooterPanel()}

      {showCookieBanner && !cookieConsentGiven && (
        <div className="cookie-banner" role="dialog" aria-label="Consentement aux cookies">
          <div className="cookie-banner-header">
            <span className="cookie-banner-icon">🍪</span>
            <h3>Cookies essentiels</h3>
          </div>
          <div className="cookie-banner-body">
            <p>
              Nous utilisons des cookies essentiels pour mémoriser votre progression, vos préférences de jeu et votre
              niveau. Ces cookies sont stockés localement dans votre navigateur.
            </p>
          </div>
          <div className="cookie-banner-actions">
            <button
              className="cookie-btn cookie-btn-primary"
              onClick={() => {
                setCookieConsentGiven(true)
                setShowCookieBanner(false)
                window.localStorage.setItem('cookie-consent', 'true')
              }}
            >
              Accepter
            </button>
            <button
              className="cookie-btn cookie-btn-secondary"
              onClick={() => {
                setCookieConsentGiven(true)
                setShowCookieBanner(false)
                window.localStorage.setItem('cookie-consent', 'false')
              }}
            >
              Refuser
            </button>
            <button className="cookie-btn cookie-btn-link" onClick={() => setShowCookieModal(true)}>
              Paramètres
            </button>
          </div>
        </div>
      )}

      {cookieConsentGiven && showCookieModal && (
        <div className="cookie-modal" role="dialog" aria-label="Paramètres de cookies" tabIndex={-1}>
          <div className="cookie-modal-content">
            <button
              className="cookie-modal-close"
              onClick={() => setShowCookieModal(false)}
              aria-label="Fermer les paramètres de cookies"
            >
              ×
            </button>
            <h2 id="cookie-modal-title">Paramètres de cookies</h2>
            <p>
              Checkmate / Studio utilise des cookies essentiels pour mémoriser votre progression et vos préférences de
              jeu.
            </p>
            <div className="cookie-modal-actions">
              <button
                className="yellow-button"
                onClick={() => {
                  window.localStorage.setItem('cookie-consent', 'true')
                  setShowCookieModal(false)
                }}
              >
                Enregistrer et fermer
              </button>
              <button
                className="gray-button"
                onClick={() => {
                  window.localStorage.setItem('cookie-consent', 'false')
                  setShowCookieModal(false)
                }}
              >
                Fermer sans sauvegarder
              </button>
            </div>
          </div>
        </div>
      )}

      {showPrivacyModal && (
        <div className="legal-modal-backdrop" role="presentation" onClick={() => setShowPrivacyModal(false)}>
          <section
            className="legal-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" aria-label="Fermer" onClick={() => setShowPrivacyModal(false)}>
              ×
            </button>
            <span className="hub-kicker">CONFIDENTIALITÉ</span>
            <h2 id="privacy-modal-title">Politique de confidentialité</h2>
            <div className="legal-content">
              <p>
                Checkmate / Studio stocke votre progression et vos préférences dans Supabase et localement dans votre
                navigateur.
              </p>
            </div>
            <button className="yellow-button" onClick={() => setShowPrivacyModal(false)}>
              Compris
            </button>
          </section>
        </div>
      )}

      {showLegalModal && (
        <div className="legal-modal-backdrop" role="presentation" onClick={() => setShowLegalModal(false)}>
          <section
            className="legal-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="legal-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" aria-label="Fermer" onClick={() => setShowLegalModal(false)}>
              ×
            </button>
            <span className="hub-kicker">MENTIONS LÉGALES</span>
            <h2 id="legal-modal-title">Mentions légales</h2>
            <div className="legal-content">
              <p>Checkmate / Studio — Application web d’échecs à but éducatif et récréatif.</p>
            </div>
            <button className="yellow-button" onClick={() => setShowLegalModal(false)}>
              Compris
            </button>
          </section>
        </div>
      )}

      {showCookiePolicyModal && (
        <div className="legal-modal-backdrop" role="presentation" onClick={() => setShowCookiePolicyModal(false)}>
          <section
            className="legal-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-policy-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" aria-label="Fermer" onClick={() => setShowCookiePolicyModal(false)}>
              ×
            </button>
            <span className="hub-kicker">POLITIQUE DE COOKIES</span>
            <h2 id="cookie-policy-modal-title">Politique de cookies</h2>
            <div className="legal-content">
              <p>Seuls des cookies / stockages locaux essentiels sont utilisés.</p>
            </div>
            <button className="yellow-button" onClick={() => setShowCookiePolicyModal(false)}>
              Compris
            </button>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
```[cite: 7]

Tu peux tester l’inscription et la connexion depuis l’onglet **Profil -> Connexion / Inscription** (`activeView === 'auth'`). Dès que tu es prêt, on passe à **l'étape 3 : vraie discussion, demande d'ami et retrait d'ami** sur Supabase !