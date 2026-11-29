/*
 * Бліді іконки на тлі секцій. Лише прикраса (aria-hidden).
 * Охайність: товщина лінії однакова на будь-якому розмірі (absoluteStrokeWidth), круглі кінці й зʼєднання,
 * у частини іконок — мʼяке кружало-підкладка, тож вони виглядають як намальовані, а не збільшені піктограми.
 * Розташування — класи d1…d8 (site.css, «Прикраса на тлі»).
 */
import {
  Atom, Award, BookOpenCheck, Braces, CalendarCheck, CalendarDays, ClipboardCheck, Clock, CodeXml, Coins, Compass, Cpu, Feather, Flag,
  Gift, GraduationCap, HandHeart, Heart, Keyboard, Lightbulb, ListChecks, Map, MessageCircleHeart, MessagesSquare, Milestone,
  MonitorPlay, MousePointer2, NotebookPen, PencilLine, PiggyBank, Puzzle, Rocket, Route, ShieldCheck, Signpost, Smile, Sparkles,
  Server, SquareTerminal, Star, Sun, Target, Timer, Trophy, Wallet, Zap,
} from 'lucide-react';

/** Знак кожного курсу: великий у першому екрані курсу й на картці фінального проєкту */
export const COURSE_MARK = { pc: Keyboard, scratch: Puzzle, ai: Sparkles, python: SquareTerminal, frontend: CodeXml, 'frontend-pro': Atom, backend: Server };

/** Набори для секцій: різні, за змістом секції */
export const DECOR = {
  demo: [Keyboard, Braces, MousePointer2, Zap, SquareTerminal, Cpu, Sparkles, CodeXml],
  calc: [CalendarDays, Wallet, Coins, PiggyBank, Timer, CalendarCheck, Gift, Clock],
  flow: [Clock, MessagesSquare, CodeXml, Lightbulb, PencilLine, MonitorPlay, Trophy, Rocket],
  trio: [ListChecks, NotebookPen, MessageCircleHeart, Award, ClipboardCheck, Star],
  quiz: [Compass, Signpost, Sparkles, Puzzle, Target, Smile],
  worry: [ShieldCheck, Heart, HandHeart, Smile, Sun, Feather],
  program: [Map, Flag, Milestone, BookOpenCheck, GraduationCap, Route, Star, Rocket],
};

/** Іконки на тлі секції: icons — компоненти lucide (до 8). */
export function Decor({ icons }) {
  return (
    <div className="cx-decor" aria-hidden="true">
      {icons.slice(0, 8).map((Icon, i) => (
        <span key={i} className={`d${i + 1}`}>
          <Icon absoluteStrokeWidth strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </span>
      ))}
    </div>
  );
}
