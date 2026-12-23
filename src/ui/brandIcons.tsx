import type { SVGProps } from 'react';
import { AlertTriangle as GlyphAlertTriangle, Archive as GlyphArchive, ArchiveRestore as GlyphArchiveRestore, ArrowDown as GlyphArrowDown, ArrowLeft as GlyphArrowLeft, ArrowRight as GlyphArrowRight, ArrowUp as GlyphArrowUp, AtSign as GlyphAtSign, Atom as GlyphAtom, BadgeCheck as GlyphBadgeCheck, Bell as GlyphBell, BellOff as GlyphBellOff, BellRing as GlyphBellRing, Bold as GlyphBold, BookOpen as GlyphBookOpen, BookPlus as GlyphBookPlus, BookmarkPlus as GlyphBookmarkPlus, CalendarClock as GlyphCalendarClock, CalendarDays as GlyphCalendarDays, CalendarPlus as GlyphCalendarPlus, Camera as GlyphCamera, Captions as GlyphCaptions, ChartColumn as GlyphChartColumn, Check as GlyphCheck, CheckCheck as GlyphCheckCheck, CheckSquare as GlyphCheckSquare, ChevronDown as GlyphChevronDown, ChevronLeft as GlyphChevronLeft, ChevronRight as GlyphChevronRight, ChevronUp as GlyphChevronUp, ChevronsLeft as GlyphChevronsLeft, ChevronsRight as GlyphChevronsRight, ChevronsUp as GlyphChevronsUp, Circle as GlyphCircle, CircleCheck as GlyphCircleCheck, CircleDashed as GlyphCircleDashed, ClipboardCheck as GlyphClipboardCheck, ClipboardList as GlyphClipboardList, ClipboardPlus as GlyphClipboardPlus, Clock as GlyphClock, CloudDownload as GlyphCloudDownload, Code2 as GlyphCode2, Cog as GlyphCog, Copy as GlyphCopy, DoorClosed as GlyphDoorClosed, DoorOpen as GlyphDoorOpen, Download as GlyphDownload, ExternalLink as GlyphExternalLink, Eye as GlyphEye, EyeOff as GlyphEyeOff, FastForward as GlyphFastForward, File as GlyphFile, FileArchive as GlyphFileArchive, FileImage as GlyphFileImage, FilePlus as GlyphFilePlus, FileText as GlyphFileText, FileUp as GlyphFileUp, FileVideo as GlyphFileVideo, Filter as GlyphFilter, Flag as GlyphFlag, Flame as GlyphFlame, FlaskConical as GlyphFlaskConical, FolderOpen as GlyphFolderOpen, Forward as GlyphForward, Gauge as GlyphGauge, GraduationCap as GlyphGraduationCap, History as GlyphHistory, Hourglass as GlyphHourglass, House as GlyphHouse, Image as GlyphImage, ImagePlus as GlyphImagePlus, Info as GlyphInfo, Italic as GlyphItalic, KeyRound as GlyphKeyRound, Languages as GlyphLanguages, Layers as GlyphLayers, LayoutGrid as GlyphLayoutGrid, Lightbulb as GlyphLightbulb, Link2 as GlyphLink2, List as GlyphList, ListChecks as GlyphListChecks, ListPlus as GlyphListPlus, Lock as GlyphLock, LockOpen as GlyphLockOpen, LogOut as GlyphLogOut, Mail as GlyphMail, MailOpen as GlyphMailOpen, Maximize as GlyphMaximize, Maximize2 as GlyphMaximize2, Megaphone as GlyphMegaphone, MessageCircle as GlyphMessageCircle, MessageSquarePlus as GlyphMessageSquarePlus, MessagesSquare as GlyphMessagesSquare, Mic as GlyphMic, Minimize as GlyphMinimize, Minimize2 as GlyphMinimize2, Minus as GlyphMinus, Moon as GlyphMoon, MoreHorizontal as GlyphMoreHorizontal, NotebookPen as GlyphNotebookPen, Palette as GlyphPalette, PanelLeftClose as GlyphPanelLeftClose, PanelLeftOpen as GlyphPanelLeftOpen, PanelRight as GlyphPanelRight, PanelRightClose as GlyphPanelRightClose, PanelRightOpen as GlyphPanelRightOpen, Paperclip as GlyphPaperclip, Pause as GlyphPause, Pencil as GlyphPencil, PictureInPicture2 as GlyphPictureInPicture2, Pin as GlyphPin, PinOff as GlyphPinOff, Play as GlyphPlay, PlayCircle as GlyphPlayCircle, Plus as GlyphPlus, Presentation as GlyphPresentation, Printer as GlyphPrinter, RefreshCw as GlyphRefreshCw, Repeat as GlyphRepeat, Reply as GlyphReply, RotateCcw as GlyphRotateCcw, RotateCw as GlyphRotateCw, Ruler as GlyphRuler, Save as GlyphSave, Scale as GlyphScale, Search as GlyphSearch, Send as GlyphSend, SendHorizontal as GlyphSendHorizontal, Settings as GlyphSettings, Settings2 as GlyphSettings2, Share2 as GlyphShare2, Shield as GlyphShield, ShieldCheck as GlyphShieldCheck, ShieldOff as GlyphShieldOff, Sigma as GlyphSigma, SkipBack as GlyphSkipBack, SkipForward as GlyphSkipForward, SlidersHorizontal as GlyphSlidersHorizontal, Smartphone as GlyphSmartphone, Smile as GlyphSmile, Square as GlyphSquare, Sun as GlyphSun, Target as GlyphTarget, Timer as GlyphTimer, Trash2 as GlyphTrash2, TriangleAlert as GlyphTriangleAlert, Underline as GlyphUnderline, Undo2 as GlyphUndo2, Upload as GlyphUpload, UserCog as GlyphUserCog, UserMinus as GlyphUserMinus, UserPlus as GlyphUserPlus, UserRound as GlyphUserRound, Users as GlyphUsers, Variable as GlyphVariable, Volume2 as GlyphVolume2, VolumeX as GlyphVolumeX, Wrench as GlyphWrench, X as GlyphX, Zap as GlyphZap } from 'lucide-react';
import type { LucideIcon as Glyph } from 'lucide-react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> { size?: number | string; strokeWidth?: number | string }
export type LucideIcon = (p: IconProps) => React.JSX.Element;

function make(Icon: Glyph): LucideIcon {
  return function InterfaceIcon({ size = 24, strokeWidth = 1.75, className, ...props }: IconProps) {
    return <Icon size={size} strokeWidth={strokeWidth} className={['bi', className].filter(Boolean).join(' ')} {...props} />;
  };
}

export const AlertTriangle = make(GlyphAlertTriangle);
export const Archive = make(GlyphArchive);
export const ArchiveRestore = make(GlyphArchiveRestore);
export const ArrowDown = make(GlyphArrowDown);
export const ArrowLeft = make(GlyphArrowLeft);
export const ArrowRight = make(GlyphArrowRight);
export const ArrowUp = make(GlyphArrowUp);
export const AtSign = make(GlyphAtSign);
export const Atom = make(GlyphAtom);
export const BadgeCheck = make(GlyphBadgeCheck);
export const Bell = make(GlyphBell);
export const BellOff = make(GlyphBellOff);
export const BellRing = make(GlyphBellRing);
export const BookOpen = make(GlyphBookOpen);
export const BookPlus = make(GlyphBookPlus);
export const BookmarkPlus = make(GlyphBookmarkPlus);
export const CalendarClock = make(GlyphCalendarClock);
export const CalendarDays = make(GlyphCalendarDays);
export const CalendarPlus = make(GlyphCalendarPlus);
export const Camera = make(GlyphCamera);
export const Captions = make(GlyphCaptions);
export const ChartColumn = make(GlyphChartColumn);
export const Check = make(GlyphCheck);
export const CheckCheck = make(GlyphCheckCheck);
export const CheckSquare = make(GlyphCheckSquare);
export const ChevronDown = make(GlyphChevronDown);
export const ChevronLeft = make(GlyphChevronLeft);
export const ChevronRight = make(GlyphChevronRight);
export const ChevronsLeft = make(GlyphChevronsLeft);
export const ChevronsRight = make(GlyphChevronsRight);
export const ChevronUp = make(GlyphChevronUp);
export const ChevronsUp = make(GlyphChevronsUp);
export const CircleCheck = make(GlyphCircleCheck);
export const CircleDashed = make(GlyphCircleDashed);
export const ClipboardCheck = make(GlyphClipboardCheck);
export const ClipboardList = make(GlyphClipboardList);
export const ClipboardPlus = make(GlyphClipboardPlus);
export const Clock = make(GlyphClock);
export const CloudDownload = make(GlyphCloudDownload);
export const Code2 = make(GlyphCode2);
export const Cog = make(GlyphCog);
export const Copy = make(GlyphCopy);
export const DoorClosed = make(GlyphDoorClosed);
export const DoorOpen = make(GlyphDoorOpen);
export const Download = make(GlyphDownload);
export const ExternalLink = make(GlyphExternalLink);
export const Eye = make(GlyphEye);
export const EyeOff = make(GlyphEyeOff);
export const FastForward = make(GlyphFastForward);
export const File = make(GlyphFile);
export const FileArchive = make(GlyphFileArchive);
export const FileImage = make(GlyphFileImage);
export const FileText = make(GlyphFileText);
export const FileUp = make(GlyphFileUp);
export const FileVideo = make(GlyphFileVideo);
export const Flag = make(GlyphFlag);
export const Flame = make(GlyphFlame);
export const FlaskConical = make(GlyphFlaskConical);
export const FolderOpen = make(GlyphFolderOpen);
export const Forward = make(GlyphForward);
export const Gauge = make(GlyphGauge);
export const GraduationCap = make(GlyphGraduationCap);
export const History = make(GlyphHistory);
export const Hourglass = make(GlyphHourglass);
export const House = make(GlyphHouse);
export const Image = make(GlyphImage);
export const ImagePlus = make(GlyphImagePlus);
export const Info = make(GlyphInfo);
export const KeyRound = make(GlyphKeyRound);
export const Languages = make(GlyphLanguages);
export const Layers = make(GlyphLayers);
export const LayoutGrid = make(GlyphLayoutGrid);
export const Lightbulb = make(GlyphLightbulb);
export const Link2 = make(GlyphLink2);
export const ListChecks = make(GlyphListChecks);
export const ListPlus = make(GlyphListPlus);
export const Lock = make(GlyphLock);
export const LockOpen = make(GlyphLockOpen);
export const LogOut = make(GlyphLogOut);
export const Mail = make(GlyphMail);
export const MailOpen = make(GlyphMailOpen);
export const Maximize = make(GlyphMaximize);
export const Maximize2 = make(GlyphMaximize2);
export const Megaphone = make(GlyphMegaphone);
export const MessageCircle = make(GlyphMessageCircle);
export const MessageSquarePlus = make(GlyphMessageSquarePlus);
export const MessagesSquare = make(GlyphMessagesSquare);
export const Mic = make(GlyphMic);
export const Minimize = make(GlyphMinimize);
export const Minimize2 = make(GlyphMinimize2);
export const Minus = make(GlyphMinus);
export const Moon = make(GlyphMoon);
export const MoreHorizontal = make(GlyphMoreHorizontal);
export const NotebookPen = make(GlyphNotebookPen);
export const Palette = make(GlyphPalette);
export const PanelLeftClose = make(GlyphPanelLeftClose);
export const PanelLeftOpen = make(GlyphPanelLeftOpen);
export const PanelRight = make(GlyphPanelRight);
export const PanelRightClose = make(GlyphPanelRightClose);
export const PanelRightOpen = make(GlyphPanelRightOpen);
export const Paperclip = make(GlyphPaperclip);
export const Pause = make(GlyphPause);
export const Pencil = make(GlyphPencil);
export const PictureInPicture2 = make(GlyphPictureInPicture2);
export const Pin = make(GlyphPin);
export const PinOff = make(GlyphPinOff);
export const Play = make(GlyphPlay);
export const PlayCircle = make(GlyphPlayCircle);
export const Plus = make(GlyphPlus);
export const Presentation = make(GlyphPresentation);
export const Printer = make(GlyphPrinter);
export const RefreshCw = make(GlyphRefreshCw);
export const Repeat = make(GlyphRepeat);
export const Reply = make(GlyphReply);
export const RotateCcw = make(GlyphRotateCcw);
export const RotateCw = make(GlyphRotateCw);
export const Ruler = make(GlyphRuler);
export const Save = make(GlyphSave);
export const Scale = make(GlyphScale);
export const Search = make(GlyphSearch);
export const Send = make(GlyphSend);
export const SendHorizontal = make(GlyphSendHorizontal);
export const Settings = make(GlyphSettings);
export const Settings2 = make(GlyphSettings2);
export const Share2 = make(GlyphShare2);
export const Shield = make(GlyphShield);
export const ShieldCheck = make(GlyphShieldCheck);
export const ShieldOff = make(GlyphShieldOff);
export const Sigma = make(GlyphSigma);
export const SkipBack = make(GlyphSkipBack);
export const SkipForward = make(GlyphSkipForward);
export const SlidersHorizontal = make(GlyphSlidersHorizontal);
export const Smartphone = make(GlyphSmartphone);
export const Smile = make(GlyphSmile);
export const Square = make(GlyphSquare);
export const Sun = make(GlyphSun);
export const Target = make(GlyphTarget);
export const Timer = make(GlyphTimer);
export const Trash2 = make(GlyphTrash2);
export const TriangleAlert = make(GlyphTriangleAlert);
export const Undo2 = make(GlyphUndo2);
export const Upload = make(GlyphUpload);
export const UserCog = make(GlyphUserCog);
export const UserMinus = make(GlyphUserMinus);
export const UserPlus = make(GlyphUserPlus);
export const UserRound = make(GlyphUserRound);
export const Users = make(GlyphUsers);
export const Variable = make(GlyphVariable);
export const Volume2 = make(GlyphVolume2);
export const VolumeX = make(GlyphVolumeX);
export const Wrench = make(GlyphWrench);
export const X = make(GlyphX);

const named: Record<string, Glyph> = {
  "warning": GlyphTriangleAlert,
  "archive": GlyphFileArchive,
  "arrow-down": GlyphArrowDown,
  "arrow-left": GlyphArrowLeft,
  "arrow-right": GlyphArrowRight,
  "arrow-up": GlyphArrowUp,
  "mail": GlyphMail,
  "atom": GlyphAtom,
  "success": GlyphCircleCheck,
  "bell": GlyphBellRing,
  "bell-off": GlyphBellOff,
  "book": GlyphBookPlus,
  "bookmark": GlyphBookmarkPlus,
  "calendar": GlyphCalendarDays,
  "calendar-plus": GlyphCalendarPlus,
  "camera": GlyphCamera,
  "captions": GlyphCaptions,
  "chart-bar": GlyphChartColumn,
  "check": GlyphCheck,
  "check-check": GlyphCheckCheck,
  "chevron-down": GlyphChevronDown,
  "chevron-left": GlyphChevronLeft,
  "chevron-right": GlyphChevronRight,
  "chevrons-left": GlyphChevronsLeft,
  "chevrons-right": GlyphChevronsRight,
  "chevron-up": GlyphChevronsUp,
  "clock": GlyphClock,
  "clipboard-check": GlyphClipboardCheck,
  "clipboard": GlyphClipboardPlus,
  "cloud-download": GlyphCloudDownload,
  "code": GlyphCode2,
  "cog": GlyphCog,
  "copy": GlyphCopy,
  "login": GlyphDoorClosed,
  "logout": GlyphLogOut,
  "download": GlyphDownload,
  "external-link": GlyphExternalLink,
  "eye": GlyphEye,
  "eye-off": GlyphEyeOff,
  "fast-forward": GlyphFastForward,
  "file": GlyphFile,
  "image": GlyphImagePlus,
  "file-text": GlyphFileText,
  "upload": GlyphUpload,
  "video": GlyphFileVideo,
  "flag": GlyphFlag,
  "flame": GlyphFlame,
  "flask": GlyphFlaskConical,
  "folder-open": GlyphFolderOpen,
  "send": GlyphSendHorizontal,
  "gauge": GlyphGauge,
  "graduation-cap": GlyphGraduationCap,
  "history": GlyphHistory,
  "hourglass": GlyphHourglass,
  "home": GlyphHouse,
  "info": GlyphInfo,
  "key": GlyphKeyRound,
  "translate": GlyphLanguages,
  "layers": GlyphLayers,
  "grid": GlyphLayoutGrid,
  "lightbulb": GlyphLightbulb,
  "link": GlyphLink2,
  "checklist": GlyphListChecks,
  "file-plus": GlyphFilePlus,
  "lock": GlyphLock,
  "unlock": GlyphLockOpen,
  "mail-open": GlyphMailOpen,
  "maximize": GlyphMaximize2,
  "megaphone": GlyphMegaphone,
  "message": GlyphMessageSquarePlus,
  "comments": GlyphMessagesSquare,
  "mic": GlyphMic,
  "minimize": GlyphMinimize2,
  "minus": GlyphMinus,
  "moon": GlyphMoon,
  "more": GlyphMoreHorizontal,
  "notebook": GlyphNotebookPen,
  "wand": GlyphPalette,
  "sidebar": GlyphPanelRightOpen,
  "paperclip": GlyphPaperclip,
  "pause": GlyphPause,
  "edit": GlyphPencil,
  "monitor": GlyphPictureInPicture2,
  "pin": GlyphPin,
  "pin-off": GlyphPinOff,
  "play": GlyphPlay,
  "plus": GlyphPlus,
  "presentation": GlyphPresentation,
  "print": GlyphPrinter,
  "refresh": GlyphRefreshCw,
  "repeat": GlyphRepeat,
  "reply": GlyphReply,
  "rotate-ccw": GlyphRotateCcw,
  "rotate-cw": GlyphRotateCw,
  "ruler": GlyphRuler,
  "save": GlyphSave,
  "scale": GlyphScale,
  "search": GlyphSearch,
  "settings": GlyphSettings2,
  "share": GlyphShare2,
  "shield": GlyphShieldCheck,
  "shield-off": GlyphShieldOff,
  "formula": GlyphSigma,
  "skip-back": GlyphSkipBack,
  "skip-forward": GlyphSkipForward,
  "sliders": GlyphSlidersHorizontal,
  "smartphone": GlyphSmartphone,
  "smile": GlyphSmile,
  "stop": GlyphSquare,
  "sun": GlyphSun,
  "target": GlyphTarget,
  "timer": GlyphTimer,
  "trash": GlyphTrash2,
  "undo": GlyphUndo2,
  "user": GlyphUserRound,
  "user-minus": GlyphUserMinus,
  "user-plus": GlyphUserPlus,
  "users": GlyphUsers,
  "function": GlyphVariable,
  "volume": GlyphVolume2,
  "volume-off": GlyphVolumeX,
  "wrench": GlyphWrench,
  "close": GlyphX,
  "task": GlyphListChecks,
  "quiz": GlyphClipboardList,
  "bolt": GlyphZap,
  "list": GlyphList,
  "bold": GlyphBold,
  "italic": GlyphItalic,
  "underline": GlyphUnderline,
  "filter": GlyphFilter,
};

/** Named icons used by configurable interface elements. */
export function NIcon({ name, ...props }: IconProps & { name: string }) {
  const Icon = make(named[name] ?? GlyphCircle);
  return <Icon {...props} />;
}
