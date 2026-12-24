"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  History,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import TennisBallAvatar from "@/components/icons/TennisBallAvatar";
import {
  fetchAdminUsersDirectoryAction,
  fetchAdminUserDetailAction,
  createBookingUserByAdminAction,
  updateBookingUserCardAction,
  updateBookingUserProfileByAdminAction,
  deleteBookingUserByAdminAction,
  verifyBookingUserByAdminAction,
  updateBookingUserDiscountTierAction,
  exportAdminUsersCsvAction,
  type AdminUserDirectoryItem,
  type AdminUserDetailData,
  type CreateAdminUserInput,
} from "@/app/actions/adminUsers";
import { fetchPricelistsAction } from "@/app/actions/pricelists";
import {
  formatDiscountTierLabel,
  getEffectiveDiscountPercent,
  parseDiscountPercentInput,
  resolveEffectiveDiscountTier,
} from "@/lib/bookings/pricing";
import { DEFAULT_DISCOUNT_TIERS, DiscountTier } from "@/lib/bookings/pricingTypes";
import type { BookingRole } from "@/lib/auth/bookingAuth";

const sanitizePercentDraft = (raw: string): string => {
  const cleaned = raw.replace(/[^0-9.,]/g, "");
  return cleaned.replace(/^0+(\d)/, "$1");
};

const formatEur = (value: number) =>
  new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR" }).format(value);

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(value)
  );

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("sk-SK", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const formatTimeRange = (start: string, end: string) => {
  const s = new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(start)
  );
  const e = new Intl.DateTimeFormat("sk-SK", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(end)
  );
  return `${s} – ${e}`;
};

const courtLabel = (courtId: string) => {
  return courtId
    .replace("tennis-clay-", "Antuka ")
    .replace("badminton-", "Bedminton ")
    .replace("tennis-", "Tenis ")
    .replace("squash-", "Squash ");
};

const roleLabels: Record<BookingRole, { label: string; badge: string }> = {
  admin: {
    label: "Administrátor",
    badge: "bg-slate-900 text-white border-slate-800",
  },
  trainer: {
    label: "Tréner",
    badge: "bg-[#DCC7F0] text-slate-950 border-[#C0A0E0] font-bold",
  },
  user: {
    label: "Používateľ",
    badge: "bg-[#FFF3B0] text-slate-950 border-[#EAD77B] font-bold",
  },
  ntc_team: {
    label: "NTC Tím",
    badge: "bg-blue-100 text-blue-950 border-blue-300 font-bold",
  },
};

const txLabels: Record<string, string> = {
  payment: "Dobitie kreditu (CardPay / Stripe)",
  booking_charge: "Platba za rezerváciu",
  refund: "Vrátenie kreditu",
  manual_adjustment: "Manuálna úprava kreditu",
  bonus: "Kreditový bonus",
};

export default function AdminUsersDirectory() {
  const [users, setUsers] = useState<AdminUserDirectoryItem[]>([]);
  const [discountTiers, setDiscountTiers] = useState<DiscountTier[]>(DEFAULT_DISCOUNT_TIERS);
  const [pendingDiscounts, setPendingDiscounts] = useState<Record<string, string>>({});
  const [savedDiscountUserId, setSavedDiscountUserId] = useState<string>("");
  const [savingTierUserId, setSavingTierUserId] = useState<string>("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | BookingRole>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    fetchPricelistsAction().then((res) => {
      if (res.success && res.pricelists.length > 0) {
        const active = res.pricelists.find((p) => p.isActive) || res.pricelists[0];
        if (active.discountTiers && active.discountTiers.length > 0) {
          setDiscountTiers(active.discountTiers);
        }
      }
    });
  }, []);

  const getTierLabel = (tierId?: string) => formatDiscountTierLabel(tierId, discountTiers);

  const getUserSavedPercent = useCallback(
    (tierId?: string) => getEffectiveDiscountPercent(tierId, discountTiers),
    [discountTiers]
  );

  const changeDiscountInput = (user: AdminUserDirectoryItem, rawValue: string) => {
    const cleaned = sanitizePercentDraft(rawValue);
    const savedPercent = getUserSavedPercent(user.discountTierId);
    const savedTier = resolveEffectiveDiscountTier(user.discountTierId, discountTiers);

    setPendingDiscounts((current) => {
      const next = { ...current };
      const parsed = parseDiscountPercentInput(cleaned);
      if (cleaned !== "" && parsed.valid && savedTier.isPercentual && parsed.percent === savedPercent) {
        delete next[user.id];
      } else {
        next[user.id] = cleaned;
      }
      return next;
    });
  };

  const hasPendingDiscountChange = (user: AdminUserDirectoryItem): boolean => {
    if (!(user.id in pendingDiscounts)) return false;
    const parsed = parseDiscountPercentInput(pendingDiscounts[user.id]);
    if (!parsed.valid) return true;
    const savedTier = resolveEffectiveDiscountTier(user.discountTierId, discountTiers);
    const savedPercent = getUserSavedPercent(user.discountTierId);
    return !savedTier.isPercentual || parsed.percent !== savedPercent;
  };

  const saveUserTier = async (user: AdminUserDirectoryItem) => {
    const draft = user.id in pendingDiscounts ? pendingDiscounts[user.id] : String(getUserSavedPercent(user.discountTierId));
    const parsed = parseDiscountPercentInput(draft);
    if (!parsed.valid) {
      alert(parsed.error);
      return;
    }

    const savedTier = resolveEffectiveDiscountTier(user.discountTierId, discountTiers);
    const savedPercent = getUserSavedPercent(user.discountTierId);
    if (savedTier.isPercentual && parsed.percent === savedPercent) {
      setPendingDiscounts((current) => {
        const next = { ...current };
        delete next[user.id];
        return next;
      });
      return;
    }

    const newTier = parsed.tierId;
    setSavingTierUserId(user.id);
    const result = await updateBookingUserDiscountTierAction(user.id, newTier);
    if (!result.success) {
      alert(result.error || "Nepodarilo sa uložiť zľavu.");
    } else {
      const storedTier = result.discountTierId || newTier;
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, discountTierId: storedTier } : item))
      );
      setPendingDiscounts((current) => {
        const next = { ...current };
        delete next[user.id];
        return next;
      });
      if (detailData && detailData.user.id === user.id) {
        setDetailData({
          ...detailData,
          user: {
            ...detailData.user,
            discountTierId: storedTier,
          },
        });
      }
      setSavedDiscountUserId(user.id);
      window.setTimeout(() => {
        setSavedDiscountUserId((curr) => (curr === user.id ? "" : curr));
      }, 2000);
    }
    setSavingTierUserId("");
  };

  // User Detail modal state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AdminUserDetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"bookings" | "wallet">("bookings");
  const [modalBookingsPage, setModalBookingsPage] = useState(1);
  const [modalWalletPage, setModalWalletPage] = useState(1);
  const MODAL_PAGE_SIZE = 10;

  // New User creation modal state
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    role: "user" as BookingRole,
    cardNumber: "",
    hasMultisport: false,
    discountPercent: "0",
    initialCreditEur: 0,
    password: "0000",
  });

  // Card assignment state in detail modal
  const [cardEditMode, setCardEditMode] = useState(false);
  const [cardEditValue, setCardEditValue] = useState("");
  const [cardActionLoading, setCardActionLoading] = useState(false);
  const [cardActionError, setCardActionError] = useState<string | null>(null);

  // Profile edit modal state
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editProfileLoading, setEditProfileLoading] = useState(false);
  const [editProfileError, setEditProfileError] = useState<string | null>(null);
  const [editProfileForm, setEditProfileForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "user" as BookingRole,
    hasMultisport: false,
    discountPercent: "0",
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Delete user modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<{
    id: string;
    name: string;
    email: string;
    bookingsCount: number;
  } | null>(null);
  const [deleteAdminPassword, setDeleteAdminPassword] = useState("");
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [verifyingUser, setVerifyingUser] = useState(false);

  const handleVerifyUserByAdmin = async (userId: string) => {
    if (!confirm("Naozaj chcete manuálne aktivovať tento používateľský účet? Používateľ sa bude môcť ihneď prihlásiť bez kliknutia na overovací e-mail.")) return;
    setVerifyingUser(true);
    try {
      const res = await verifyBookingUserByAdminAction(userId);
      if (res.success) {
        if (detailData && detailData.user.id === userId) {
          setDetailData({
            ...detailData,
            user: { ...detailData.user, emailVerified: true },
          });
        }
        await loadUsers(page, query, roleFilter);
        alert(res.message || "Účet bol úspešne aktivovaný.");
      } else {
        alert(res.error || "Nepodarilo sa aktivovať účet.");
      }
    } catch (err: any) {
      alert("Chyba pri aktivácii: " + (err?.message || err));
    } finally {
      setVerifyingUser(false);
    }
  };

  const [isPending, startTransition] = useTransition();

  const loadUsers = useCallback(
    async (targetPage: number, targetQuery: string, targetRole: "all" | BookingRole) => {
      setLoading(true);
      setError(null);
      const res = await fetchAdminUsersDirectoryAction(targetPage, targetQuery, targetRole);
      if (res.success) {
        setUsers(res.users);
        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotalCount(res.totalCount);
        if (res.currentUserId) {
          setCurrentUserId(res.currentUserId);
        }
      } else {
        setError(res.error || "Chyba načítania používateľov");
      }
      setLoading(false);
    },
    []
  );

  const openDeleteUserModal = (user: { id: string; name: string; email: string; bookingsCount: number }) => {
    setUserToDelete(user);
    setDeleteAdminPassword("");
    setShowDeletePassword(false);
    setDeleteError(null);
    setDeleteModalOpen(true);
  };

  const handleDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToDelete) return;
    if (!deleteAdminPassword.trim()) {
      setDeleteError("Zadajte vaše prihlasovacie heslo.");
      return;
    }
    setDeleteLoading(true);
    setDeleteError(null);

    const res = await deleteBookingUserByAdminAction(userToDelete.id, deleteAdminPassword);
    if (res.success) {
      const deletedId = userToDelete.id;
      setDeleteModalOpen(false);
      setUserToDelete(null);
      setDeleteAdminPassword("");
      if (selectedUserId === deletedId) {
        closeDetail();
      }
      await loadUsers(page, query, roleFilter);
    } else {
      setDeleteError(res.error || "Používateľa sa nepodarilo zmazať.");
    }
    setDeleteLoading(false);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const res = await exportAdminUsersCsvAction(query, roleFilter);
      if (res.success && res.csvContent) {
        const blob = new Blob([res.csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", res.fileName || "pouzivatelia_export.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        alert(res.error || "Exportovanie používateľov zlyhalo.");
      }
    } catch (err: any) {
      alert("Chyba pri sťahovaní CSV: " + (err?.message || err));
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      startTransition(() => {
        loadUsers(page, query, roleFilter);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [page, query, roleFilter, loadUsers]);

  const openDetail = async (userId: string) => {
    setSelectedUserId(userId);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    setActiveTab("bookings");
    setModalBookingsPage(1);
    setModalWalletPage(1);
    setCardEditMode(false);
    setCardEditValue("");
    setCardActionError(null);

    const res = await fetchAdminUserDetailAction(userId);
    if (res.success) {
      setDetailData(res.detail);
      setEditProfileForm({
        name: res.detail.user.name,
        email: res.detail.user.email,
        phone: res.detail.user.phone || "",
        role: res.detail.user.role,
        hasMultisport: res.detail.user.hasMultisport,
        discountPercent: String(getEffectiveDiscountPercent(res.detail.user.discountTierId, discountTiers)),
      });
    } else {
      setDetailError(res.error || "Nepodarilo sa načítať detail.");
    }
    setDetailLoading(false);
  };

  const closeDetail = () => {
    setSelectedUserId(null);
    setDetailData(null);
    setCardEditMode(false);
    setEditProfileOpen(false);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateUserLoading(true);
    setCreateUserError(null);

    const firstName = createForm.firstName.trim();
    const lastName = createForm.lastName.trim();

    if (!firstName || !lastName) {
      setCreateUserError("Meno a priezvisko sú povinné.");
      setCreateUserLoading(false);
      return;
    }

    const discountParsed = parseDiscountPercentInput(createForm.discountPercent);
    if (!discountParsed.valid) {
      setCreateUserError(discountParsed.error);
      setCreateUserLoading(false);
      return;
    }

    const fullName = `${firstName} ${lastName}`.trim();

    const res = await createBookingUserByAdminAction({
      name: fullName,
      email: createForm.email,
      phone: createForm.phone || undefined,
      role: createForm.role,
      cardNumber: createForm.cardNumber || undefined,
      hasMultisport: Boolean(createForm.hasMultisport),
      discountTierId: discountParsed.tierId,
      initialCreditEur: Number(createForm.initialCreditEur || 0),
      password: createForm.password || undefined,
    });

    if (res.success) {
      setCreateUserOpen(false);
      setCreateForm({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        role: "user",
        cardNumber: "",
        hasMultisport: false,
        discountPercent: "0",
        initialCreditEur: 0,
        password: "0000",
      });
      loadUsers(1, "", "all");
      if (res.user?.id) {
        openDetail(res.user.id);
      }
    } else {
      setCreateUserError(res.error || "Používateľa sa nepodarilo vytvoriť.");
    }
    setCreateUserLoading(false);
  };

  const handleSaveCard = async () => {
    if (!detailData) return;
    setCardActionLoading(true);
    setCardActionError(null);

    const res = await updateBookingUserCardAction(detailData.user.id, cardEditValue);
    if (res.success) {
      setDetailData({
        ...detailData,
        user: { ...detailData.user, cardNumber: res.cardNumber || null },
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === detailData.user.id ? { ...u, cardNumber: res.cardNumber || null } : u
        )
      );
      setCardEditMode(false);
      setCardEditValue("");
    } else {
      setCardActionError(res.error || "Kartu sa nepodarilo uložiť.");
    }
    setCardActionLoading(false);
  };

  const handleRemoveCard = async () => {
    if (!detailData) return;
    if (!window.confirm("Naozaj chcete odobrať klubovú kartu tomuto používateľovi? Stratí nárok na klubové zľavy.")) {
      return;
    }

    setCardActionLoading(true);
    setCardActionError(null);

    const res = await updateBookingUserCardAction(detailData.user.id, null);
    if (res.success) {
      setDetailData({
        ...detailData,
        user: { ...detailData.user, cardNumber: null },
      });
      setUsers((prev) =>
        prev.map((u) => (u.id === detailData.user.id ? { ...u, cardNumber: null } : u))
      );
    } else {
      setCardActionError(res.error || "Kartu sa nepodarilo odobrať.");
    }
    setCardActionLoading(false);
  };

  const handleToggleMultisport = async () => {
    if (!detailData) return;
    const targetState = !detailData.user.hasMultisport;
    setCardActionLoading(true);
    setCardActionError(null);

    const res = await updateBookingUserProfileByAdminAction(detailData.user.id, {
      name: detailData.user.name,
      email: detailData.user.email,
      phone: detailData.user.phone,
      role: detailData.user.role,
      cardNumber: detailData.user.cardNumber,
      hasMultisport: targetState,
    });

    if (res.success) {
      setDetailData({
        ...detailData,
        user: { ...detailData.user, hasMultisport: targetState },
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === detailData.user.id ? { ...u, hasMultisport: targetState } : u
        )
      );
      setEditProfileForm((prev) => ({ ...prev, hasMultisport: targetState }));
    } else {
      setCardActionError(res.error || "Nepodarilo sa aktualizovať MultiSport status.");
    }
    setCardActionLoading(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData) return;

    const discountParsed = parseDiscountPercentInput(editProfileForm.discountPercent);
    if (!discountParsed.valid) {
      setEditProfileError(discountParsed.error);
      setEditProfileLoading(false);
      return;
    }

    setEditProfileLoading(true);
    setEditProfileError(null);

    const res = await updateBookingUserProfileByAdminAction(detailData.user.id, {
      name: editProfileForm.name,
      email: editProfileForm.email,
      phone: editProfileForm.phone || null,
      role: editProfileForm.role,
      cardNumber: detailData.user.cardNumber,
      hasMultisport: editProfileForm.hasMultisport,
      discountTierId: discountParsed.tierId,
    });

    if (res.success) {
      setDetailData({
        ...detailData,
        user: {
          ...detailData.user,
          name: editProfileForm.name,
          email: editProfileForm.email,
          phone: editProfileForm.phone || null,
          role: editProfileForm.role,
          hasMultisport: editProfileForm.hasMultisport,
          discountTierId: discountParsed.tierId,
        },
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === detailData.user.id
            ? {
              ...u,
              name: editProfileForm.name,
              email: editProfileForm.email,
              phone: editProfileForm.phone || null,
              role: editProfileForm.role,
              hasMultisport: editProfileForm.hasMultisport,
              discountTierId: discountParsed.tierId,
            }
            : u
        )
      );
      setEditProfileOpen(false);
    } else {
      setEditProfileError(res.error || "Profil sa nepodarilo uložiť.");
    }
    setEditProfileLoading(false);
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Top search, Actions & Filter bar */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 lg:p-6 shadow-[0_12px_35px_rgba(15,23,42,0.06)]">
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 flex-1">
            <div className="flex items-center gap-2 flex-1 max-w-md w-full">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      startTransition(() => {
                        loadUsers(1, query, roleFilter);
                      });
                    }
                  }}
                  placeholder="Hľadať podľa mena, emailu, tel. alebo karty..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-xs sm:text-sm font-medium text-slate-900 transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-4 focus:ring-emerald-500/10"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                      startTransition(() => {
                        loadUsers(1, "", roleFilter);
                      });
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* "Hľadať" Button */}
              <button
                type="button"
                onClick={() => {
                  startTransition(() => {
                    loadUsers(1, query, roleFilter);
                  });
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-700 shadow-xs transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer shrink-0 active:scale-[0.98]"
                title="Spustiť vyhľadávanie"
              >
                <Search className="h-4 w-4 text-slate-500" />
                <span>Hľadať</span>
              </button>
            </div>

            {/* Action buttons: Nový používateľ + Exportovať CSV */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* "+ Nový používateľ" Button */}
              <button
                type="button"
                onClick={() => {
                  setCreateUserError(null);
                  setCreateUserOpen(true);
                }}
                className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 shadow-xs transition hover:bg-slate-200 hover:text-slate-900 cursor-pointer shrink-0 active:scale-[0.98] w-full sm:w-auto"
              >
                <UserPlus className="h-4 w-4 text-slate-500" />
                <span>Nový používateľ</span>
              </button>

              {/* Exportovať CSV Button */}
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={isExporting || totalCount === 0}
                className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-600/30 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-100 hover:border-emerald-600/50 cursor-pointer shrink-0 active:scale-[0.98] disabled:opacity-50 w-full sm:w-auto"
                title="Stiahnuť zoznam používateľov do tabuľky Excel (CSV s UTF-8 BOM)"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
                ) : (
                  <Download className="h-4 w-4 text-emerald-700" />
                )}
                <span>Exportovať CSV</span>
              </button>
            </div>
          </div>

          {/* Role Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "Všetci" },
                { id: "user", label: "Používatelia" },
                { id: "trainer", label: "Tréneri" },
                { id: "ntc_team", label: "NTC Tím" },
                { id: "admin", label: "Administrátori" },
              ] as const
            ).map((filter) => {
              const active = roleFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    setRoleFilter(filter.id);
                    setPage(1);
                  }}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${active
                    ? "bg-slate-950 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Count summary */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>
            Nájdených <strong>{totalCount}</strong> používateľov
          </span>
          {loading && (
            <span className="flex items-center gap-1.5 text-emerald-600 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Načítavam...
            </span>
          )}
        </div>
      </section>

      {/* Error state */}
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Desktop Table View */}
      <section className="hidden md:block overflow-x-auto rounded-3xl border border-slate-200/90 bg-white shadow-[0_12px_35px_rgba(15,23,42,0.06)]">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-6 py-4">Používateľ</th>
              <th className="px-6 py-4">Kontakt</th>
              <th className="px-6 py-4">Číslo karty</th>
              <th className="px-6 py-4">Rola</th>
              <th className="px-6 py-4">Zľava (cenník)</th>
              <th className="px-6 py-4">Kredit</th>
              <th className="px-6 py-4">Rezervácie</th>
              <th className="px-6 py-4 text-right">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((user) => (
              <tr
                key={user.id}
                onClick={() => openDetail(user.id)}
                className="group cursor-pointer transition hover:bg-slate-50/80"
              >
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <TennisBallAvatar name={user.name} className="h-10 w-10 rounded-2xl shadow-xs" textSize="text-xs" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="block font-bold text-slate-900 group-hover:text-emerald-700 transition">
                          {user.name}
                        </strong>
                        {!user.emailVerified && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" title="E-mail ešte nebol overený">
                            Neoverený
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        Reg. {formatDate(user.createdAt)}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="space-y-0.5 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> {user.email}
                    </span>
                    {user.phone && (
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Phone className="h-3.5 w-3.5 text-slate-400" /> {user.phone}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-mono font-bold text-slate-700">
                    <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                    {user.cardNumber || "—"}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold shadow-2xs ${roleLabels[user.role]?.badge || "bg-slate-100 text-slate-800"
                      }`}
                  >
                    {roleLabels[user.role]?.label || user.role}
                  </span>
                </td>
                <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                  {user.role === "admin" || user.role === "ntc_team" ? (
                    <span className="font-mono text-slate-400 font-bold">—</span>
                  ) : (
                    (() => {
                      const draftValue =
                        user.id in pendingDiscounts
                          ? pendingDiscounts[user.id]
                          : String(getUserSavedPercent(user.discountTierId));
                      const parsedDraft = parseDiscountPercentInput(draftValue);
                      const isDirty = hasPendingDiscountChange(user);
                      const isSaving = savingTierUserId === user.id;
                      const isJustSaved = savedDiscountUserId === user.id && !isDirty;

                      return (
                        <div className="flex items-center gap-2">
                          <div className="relative w-24 shrink-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftValue}
                              disabled={isSaving}
                              onFocus={(event) => event.currentTarget.select()}
                              onChange={(event) => changeDiscountInput(user, event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  if (isDirty) void saveUserTier(user);
                                }
                              }}
                              placeholder="0"
                              aria-label={`Zľava v percentách pre ${user.name}`}
                              className={`w-full rounded-xl border bg-white py-2 pl-3 pr-7 text-xs font-bold text-slate-800 shadow-2xs transition focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-100 ${
                                !parsedDraft.valid
                                  ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                                  : isDirty
                                    ? "border-emerald-500 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                                    : "border-slate-200 hover:border-slate-300 focus:border-slate-400"
                              }`}
                            />
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                              %
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isSaving || !isDirty || !parsedDraft.valid}
                            onClick={() => void saveUserTier(user)}
                            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition shrink-0 ${
                              isDirty && parsedDraft.valid
                                ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700 cursor-pointer active:scale-[0.98]"
                                : isJustSaved
                                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default"
                                  : "border border-slate-200 bg-slate-100 text-slate-400 cursor-default"
                            }`}
                          >
                            {isSaving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isJustSaved ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : null}
                            <span>{isJustSaved ? "Uložené" : "Uložiť"}</span>
                          </button>
                        </div>
                      );
                    })()
                  )}
                </td>
                <td className="px-6 py-4">
                  {user.role === "admin" || user.role === "ntc_team" ? (
                    <span className="font-mono text-slate-400 font-bold">—</span>
                  ) : (
                    <strong
                      className={`text-sm font-bold ${user.walletBalanceEur > 0 ? "text-emerald-600" : "text-slate-600"
                        }`}
                    >
                      {formatEur(user.walletBalanceEur)}
                    </strong>
                  )}
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                    <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                    {user.bookingsCount}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition group-hover:border-emerald-400 group-hover:bg-emerald-50 group-hover:text-emerald-700"
                    >
                      Otvoriť históriu →
                    </button>
                    {currentUserId !== user.id && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeleteUserModal({
                            id: user.id,
                            name: user.name,
                            email: user.email,
                            bookingsCount: user.bookingsCount,
                          });
                        }}
                        title="Zmazať používateľa"
                        className="cursor-pointer rounded-xl border border-rose-200 bg-white p-1.5 text-rose-500 shadow-2xs transition hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && !loading && (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-500">
                  Nenašli sa žiadni používatelia pre zadané kritériá.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* Mobile Card List View */}
      <section className="md:hidden space-y-3">
        {users.map((user) => (
          <div
            key={user.id}
            onClick={() => openDetail(user.id)}
            className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition active:scale-[0.99]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <TennisBallAvatar name={user.name} className="h-10 w-10 rounded-2xl shadow-xs" textSize="text-xs" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <strong className="block text-sm font-bold text-slate-900">{user.name}</strong>
                    {!user.emailVerified && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                        Neoverený
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">{user.email}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold shadow-2xs ${roleLabels[user.role]?.badge || "bg-slate-100 text-slate-800"
                    }`}
                >
                  {roleLabels[user.role]?.label || user.role}
                </span>
                {currentUserId !== user.id && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openDeleteUserModal({
                        id: user.id,
                        name: user.name,
                        email: user.email,
                        bookingsCount: user.bookingsCount,
                      });
                    }}
                    title="Zmazať používateľa"
                    className="rounded-lg border border-rose-200 bg-white p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-xs">
              <div>
                <span className="block text-[10px] text-slate-400">Karta</span>
                <span className="font-mono font-bold text-slate-700">
                  {user.cardNumber || "—"}
                </span>
              </div>
              <div onClick={(e) => e.stopPropagation()} className="col-span-2 sm:col-span-1">
                <span className="block text-[10px] text-slate-400 mb-1">Zľava (cenník)</span>
                {user.role === "admin" || user.role === "ntc_team" ? (
                  <span className="font-mono text-slate-400 font-bold text-xs">—</span>
                ) : (
                  (() => {
                    const draftValue =
                      user.id in pendingDiscounts
                        ? pendingDiscounts[user.id]
                        : String(getUserSavedPercent(user.discountTierId));
                    const parsedDraft = parseDiscountPercentInput(draftValue);
                    const isDirty = hasPendingDiscountChange(user);
                    const isSaving = savingTierUserId === user.id;
                    const isJustSaved = savedDiscountUserId === user.id && !isDirty;

                    return (
                      <div className="flex items-center gap-1.5">
                        <div className="relative w-20 shrink-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={draftValue}
                            disabled={isSaving}
                            onFocus={(event) => event.currentTarget.select()}
                            onChange={(event) => changeDiscountInput(user, event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                if (isDirty) void saveUserTier(user);
                              }
                            }}
                            placeholder="0"
                            aria-label={`Zľava v percentách pre ${user.name}`}
                            className={`w-full rounded-xl border bg-slate-50/80 py-1.5 pl-2.5 pr-6 text-xs font-bold text-slate-800 shadow-2xs focus:bg-white focus:outline-hidden disabled:cursor-not-allowed disabled:bg-slate-100 ${
                              !parsedDraft.valid
                                ? "border-rose-400 focus:border-rose-500"
                                : isDirty
                                  ? "border-emerald-500 focus:border-emerald-600"
                                  : "border-slate-200"
                            }`}
                          />
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            %
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isSaving || !isDirty || !parsedDraft.valid}
                          onClick={() => void saveUserTier(user)}
                          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold shrink-0 transition ${
                            isDirty && parsedDraft.valid
                              ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
                              : isJustSaved
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default"
                                : "border border-slate-200 bg-slate-100 text-slate-400 cursor-default"
                          }`}
                        >
                          {isSaving ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isJustSaved ? (
                            <Check className="h-3 w-3" />
                          ) : null}
                          <span>{isJustSaved ? "Uložené" : "Uložiť"}</span>
                        </button>
                      </div>
                    );
                  })()
                )}
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Zostatok</span>
                {user.role === "admin" || user.role === "ntc_team" ? (
                  <span className="font-mono text-slate-400 font-bold text-xs">—</span>
                ) : (
                  <span
                    className={`font-bold ${user.walletBalanceEur > 0 ? "text-emerald-600" : "text-slate-700"
                      }`}
                  >
                    {formatEur(user.walletBalanceEur)}
                  </span>
                )}
              </div>
              <div className="text-right sm:text-left">
                <span className="block text-[10px] text-slate-400">Rezervácie</span>
                <span className="font-bold text-slate-700">{user.bookingsCount}</span>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-xs">
          <span className="text-xs text-slate-500">
            Strana <strong>{page}</strong> z <strong>{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" /> Predchádzajúca
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
            >
              Nasledujúca <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUserId && (
        <div
          className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity"
            onClick={closeDetail}
          />
          <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-emerald-50/40 p-4 sm:p-6">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="flex items-start justify-between gap-3 w-full sm:w-auto">
                  <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                    <TennisBallAvatar
                      name={detailData?.user.name || "NTC"}
                      className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl shadow-md shrink-0"
                      textSize="text-sm"
                    />
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-2xl font-bold text-slate-950 truncate">
                        {detailData?.user.name || "Načítavam..."}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="flex items-center gap-1 text-slate-700 break-all">
                          <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {detailData?.user.email}
                        </span>
                        {detailData?.user.phone && (
                          <span className="flex items-center gap-1 text-slate-700">
                            <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" /> {detailData?.user.phone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {/* Close button on mobile right at the top-right corner */}
                  <button
                    type="button"
                    onClick={closeDetail}
                    className="sm:hidden shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-slate-400 shadow-2xs hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
                    title="Zavrieť"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Action buttons (Zmazať, Upraviť profil, Aktivovať) + desktop close button */}
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  {detailData && !detailData.user.emailVerified && (
                    <button
                      type="button"
                      disabled={verifyingUser}
                      onClick={() => handleVerifyUserByAdmin(detailData.user.id)}
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 cursor-pointer transition active:scale-[0.98] disabled:opacity-50"
                      title="Ručne aktivovať používateľský účet"
                    >
                      {verifyingUser ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
                      <span>Aktivovať účet</span>
                    </button>
                  )}
                  {detailData && currentUserId !== detailData.user.id && (
                    <button
                      type="button"
                      onClick={() => {
                        openDeleteUserModal({
                          id: detailData.user.id,
                          name: detailData.user.name,
                          email: detailData.user.email,
                          bookingsCount: detailData.bookings.length,
                        });
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-1.5 text-xs font-bold text-rose-700 shadow-2xs hover:bg-rose-100 hover:text-rose-800 cursor-pointer transition active:scale-[0.98]"
                      title="Zmazať používateľa"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      <span>Zmazať</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditProfileError(null);
                      setEditProfileOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition active:scale-[0.98]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-slate-400" />
                    <span>Upraviť profil</span>
                  </button>
                  {/* Close button on desktop */}
                  <button
                    type="button"
                    onClick={closeDetail}
                    className="hidden sm:flex rounded-xl border border-slate-200 bg-white p-2 text-slate-400 shadow-2xs hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
                    title="Zavrieť"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* User meta badges & controls */}
              {detailData && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    {!detailData.user.emailVerified && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 shadow-2xs">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        <span>Čaká na overenie e-mailu</span>
                      </span>
                    )}
                    <span
                      className={`rounded-lg border px-2.5 py-1 font-bold shadow-2xs ${roleLabels[detailData.user.role]?.badge || "bg-slate-100 text-slate-800"
                        }`}
                    >
                      {roleLabels[detailData.user.role]?.label || detailData.user.role}
                    </span>
                    {detailData.user.role !== "ntc_team" && detailData.user.role !== "admin" && (
                      <>
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-bold text-indigo-800 border border-indigo-200">
                          Zľava: {getTierLabel(detailData.user.discountTierId)}
                        </span>
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 border border-emerald-200">
                          Kredit: {formatEur(detailData.user.walletBalanceEur)}
                        </span>
                      </>
                    )}
                    <span className="text-slate-400 text-xs">
                      Registrovaný: {formatDate(detailData.user.createdAt)}
                    </span>
                  </div>

                  {/* Card & MultiSport Control Bar */}
                  <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-slate-200/70 text-xs">
                    {/* NTC Card management */}
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs">
                      <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="font-semibold text-slate-600">Klubová karta:</span>
                      {detailData.user.cardNumber ? (
                        <>
                          <span className="font-mono font-bold text-slate-900">{detailData.user.cardNumber}</span>
                          {!cardEditMode && (
                            <div className="flex items-center border-l border-slate-200 pl-2 ml-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setCardEditValue(detailData.user.cardNumber || "");
                                  setCardEditMode(true);
                                }}
                                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                              >
                                Zmeniť PIN
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="text-slate-400 italic">Nepriradená</span>
                          {!cardEditMode && (
                            <button
                              type="button"
                              onClick={() => {
                                setCardEditValue("");
                                setCardEditMode(true);
                              }}
                              className="ml-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                            >
                              + Priradiť kartu
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Inline Card PIN Edit Form */}
                    {cardEditMode && (
                      <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                        <input
                          type="text"
                          value={cardEditValue}
                          onChange={(e) => setCardEditValue(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          placeholder="4-miestny PIN"
                          maxLength={4}
                          className="w-28 font-mono text-center text-xs font-bold rounded-xl border border-emerald-400 bg-white px-2 py-1 outline-none ring-2 ring-emerald-100"
                        />
                        <button
                          type="button"
                          disabled={cardActionLoading || cardEditValue.length < 1}
                          onClick={handleSaveCard}
                          className="rounded-xl bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs"
                        >
                          Uložiť
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardEditMode(false)}
                          className="rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs text-slate-500 hover:bg-slate-50 cursor-pointer"
                        >
                          Zrušiť
                        </button>
                      </div>
                    )}

                    {cardActionError && (
                      <span className="text-xs font-semibold text-red-600">{cardActionError}</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Tab Navigation */}
            <div className="flex border-b border-slate-200 bg-slate-50/50 px-6">
              <button
                type="button"
                onClick={() => setActiveTab("bookings")}
                className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition ${activeTab === "bookings"
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
              >
                <CalendarDays className="h-4 w-4" />
                Rezervácie ({detailData?.bookings.length || 0})
              </button>
              {detailData?.user.role !== "ntc_team" && detailData?.user.role !== "admin" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("wallet")}
                  className={`flex items-center gap-2 border-b-2 py-3 px-4 text-xs font-bold transition ${
                    activeTab === "wallet"
                      ? "border-emerald-600 text-emerald-700"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Coins className="h-4 w-4" />
                  Pohyby kreditu ({detailData?.transactions.length || 0})
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {detailLoading && (
                <div className="flex items-center justify-center py-12 text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                  <span className="ml-2 text-sm">Načítavam kompletnú históriu...</span>
                </div>
              )}

              {detailError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
                  {detailError}
                </div>
              )}

              {/* Bookings Tab */}
              {!detailLoading && detailData && activeTab === "bookings" && (
                <div className="space-y-3">
                  {detailData.bookings
                    .slice(
                      (modalBookingsPage - 1) * MODAL_PAGE_SIZE,
                      modalBookingsPage * MODAL_PAGE_SIZE
                    )
                    .map((booking) => {
                      const isCancelled = booking.status === "cancelled";
                      return (
                        <div
                          key={booking.id}
                          className={`rounded-2xl border p-4 transition ${isCancelled
                            ? "border-slate-200 bg-slate-50/50 opacity-60"
                            : "border-slate-200 bg-white shadow-2xs hover:border-emerald-300"
                            }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <strong className="text-sm font-bold text-slate-900">
                                  {courtLabel(booking.courtId)}
                                </strong>
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${isCancelled
                                    ? "bg-red-50 text-red-700 border border-red-200"
                                    : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    }`}
                                >
                                  {isCancelled ? "Zrušená" : "Potvrdená"}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-500">
                                {formatDate(booking.startAt)}, {formatTimeRange(booking.startAt, booking.endAt)}
                              </p>
                            </div>
                            <div className="text-right">
                              <strong className="block text-sm font-bold text-slate-900">
                                {formatEur(booking.priceEur)}
                              </strong>
                              <span className="text-[10px] text-slate-400">
                                Vytvorené {formatDateTime(booking.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {detailData.bookings.length > MODAL_PAGE_SIZE && (
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>
                        Strana <strong>{modalBookingsPage}</strong> z{" "}
                        <strong>
                          {Math.max(1, Math.ceil(detailData.bookings.length / MODAL_PAGE_SIZE))}
                        </strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={modalBookingsPage <= 1}
                          onClick={() => setModalBookingsPage((p) => Math.max(1, p - 1))}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" /> Predchádzajúca
                        </button>
                        <button
                          type="button"
                          disabled={
                            modalBookingsPage >=
                            Math.ceil(detailData.bookings.length / MODAL_PAGE_SIZE)
                          }
                          onClick={() => setModalBookingsPage((p) => p + 1)}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
                        >
                          Nasledujúca <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {detailData.bookings.length === 0 && (
                    <div className="py-12 text-center text-sm text-slate-400">
                      Tento používateľ zatiaľ nemá žiadne rezervácie.
                    </div>
                  )}
                </div>
              )}

              {/* Wallet Transactions Tab */}
              {!detailLoading && detailData && activeTab === "wallet" && (
                <div className="space-y-3">
                  {detailData.transactions
                    .slice(
                      (modalWalletPage - 1) * MODAL_PAGE_SIZE,
                      modalWalletPage * MODAL_PAGE_SIZE
                    )
                    .map((tx) => {
                      const isPositive =
                        tx.type === "payment" || tx.type === "refund" || tx.type === "bonus" || tx.amountEur > 0;
                      return (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`grid h-9 w-9 place-items-center rounded-xl ${isPositive
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-red-50 text-red-600"
                                }`}
                            >
                              {isPositive ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <b className="block text-xs font-bold text-slate-900">
                                {txLabels[tx.type] || tx.type}
                              </b>
                              <span className="text-[11px] text-slate-400">
                                {formatDateTime(tx.createdAt)}
                              </span>
                            </div>
                          </div>
                          <div className="text-right">
                            <strong
                              className={`text-sm font-bold ${isPositive ? "text-emerald-600" : "text-slate-900"
                                }`}
                            >
                              {isPositive ? "+" : ""}
                              {formatEur(tx.amountEur)}
                            </strong>
                          </div>
                        </div>
                      );
                    })}

                  {detailData.transactions.length > MODAL_PAGE_SIZE && (
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>
                        Strana <strong>{modalWalletPage}</strong> z{" "}
                        <strong>
                          {Math.max(1, Math.ceil(detailData.transactions.length / MODAL_PAGE_SIZE))}
                        </strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={modalWalletPage <= 1}
                          onClick={() => setModalWalletPage((p) => Math.max(1, p - 1))}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" /> Predchádzajúca
                        </button>
                        <button
                          type="button"
                          disabled={
                            modalWalletPage >=
                            Math.ceil(detailData.transactions.length / MODAL_PAGE_SIZE)
                          }
                          onClick={() => setModalWalletPage((p) => p + 1)}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 hover:bg-slate-50"
                        >
                          Nasledujúca <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {detailData.transactions.length === 0 && (
                    <div className="py-12 text-center text-sm text-slate-400">
                      Zatiaľ žiadne pohyby kreditu.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-slate-200 bg-slate-50/80 px-6 py-3 text-right">
              <button
                type="button"
                onClick={closeDetail}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-100"
              >
                Zavrieť
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {createUserOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity" onClick={() => setCreateUserOpen(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 p-5 sm:p-6">
              <div>
                <h3 className="text-lg font-bold text-slate-950">Vytvoriť nového používateľa</h3>
                <p className="text-xs text-slate-500 mt-0.5">Rýchle založenie klienta na recepcii s kartou a kreditom.</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 shadow-2xs hover:bg-slate-50 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {createUserError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  {createUserError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Meno *</label>
                  <input
                    type="text"
                    required
                    value={createForm.firstName}
                    onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                    placeholder="Ján"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Priezvisko *</label>
                  <input
                    type="text"
                    required
                    value={createForm.lastName}
                    onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                    placeholder="Novák"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="klient@email.sk"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Telefón</label>
                  <input
                    type="tel"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="+421 900 123 456"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={createForm.role === "ntc_team" || createForm.role === "admin" ? "sm:col-span-2" : ""}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rola</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as BookingRole })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  >
                    <option value="user">Používateľ (Klient)</option>
                    <option value="trainer">Tréner</option>
                    <option value="ntc_team">NTC Tím</option>
                    <option value="admin">Administrátor</option>
                  </select>
                </div>
                {createForm.role !== "ntc_team" && createForm.role !== "admin" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Pridelená zľava (%)</label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={createForm.discountPercent}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          setCreateForm({
                            ...createForm,
                            discountPercent: sanitizePercentDraft(e.target.value),
                          })
                        }
                        placeholder="0"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-9 text-sm font-bold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                      />
                      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Klubová karta (PIN)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={createForm.cardNumber}
                  onChange={(e) => setCreateForm({ ...createForm, cardNumber: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                  placeholder=""
                  className="w-full font-mono text-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
              </div>

              <div className={`grid grid-cols-1 ${createForm.role === "ntc_team" || createForm.role === "admin" ? "" : "sm:grid-cols-2"} gap-3 pt-1`}>
                {createForm.role !== "ntc_team" && createForm.role !== "admin" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Počiatočný kredit (€)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={createForm.initialCreditEur}
                      onChange={(e) => setCreateForm({ ...createForm, initialCreditEur: Number(e.target.value) })}
                      placeholder="0"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Počiatočné heslo</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateUserOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Zrušiť
                </button>
                <button
                  type="submit"
                  disabled={createUserLoading}
                  className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {createUserLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4 text-slate-300" />}
                  <span>{createUserLoading ? "Vytváram..." : "Vytvoriť používateľa"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editProfileOpen && detailData && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity" onClick={() => setEditProfileOpen(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 p-5">
              <div>
                <h3 className="text-base font-bold text-slate-950">Upraviť profil používateľa</h3>
                <p className="text-xs text-slate-500">Úprava kontaktných údajov a oprávnení.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 shadow-2xs hover:bg-slate-50 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-3.5">
              {editProfileError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  {editProfileError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Meno</label>
                <input
                  type="text"
                  required
                  value={editProfileForm.name}
                  onChange={(e) => setEditProfileForm({ ...editProfileForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={editProfileForm.email}
                  onChange={(e) => setEditProfileForm({ ...editProfileForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telefón</label>
                <input
                  type="tel"
                  value={editProfileForm.phone}
                  onChange={(e) => setEditProfileForm({ ...editProfileForm, phone: e.target.value })}
                  placeholder="+421 900 123 456"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className={editProfileForm.role === "ntc_team" || editProfileForm.role === "admin" ? "sm:col-span-2" : ""}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rola</label>
                  <select
                    value={editProfileForm.role}
                    onChange={(e) => setEditProfileForm({ ...editProfileForm, role: e.target.value as BookingRole })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  >
                    <option value="user">Používateľ (Klient)</option>
                    <option value="trainer">Tréner</option>
                    <option value="ntc_team">NTC Tím</option>
                    <option value="admin">Administrátor</option>
                  </select>
                </div>
                {editProfileForm.role !== "ntc_team" && editProfileForm.role !== "admin" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Pridelená zľava (%)</label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editProfileForm.discountPercent}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          setEditProfileForm({
                            ...editProfileForm,
                            discountPercent: sanitizePercentDraft(e.target.value),
                          })
                        }
                        placeholder="0"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-9 text-sm font-bold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                      />
                      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Zrušiť
                </button>
                <button
                  type="submit"
                  disabled={editProfileLoading}
                  className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-orange-500 hover:to-amber-500 disabled:opacity-50 cursor-pointer"
                >
                  {editProfileLoading ? "Ukladám..." : "Uložiť zmeny"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteModalOpen && userToDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center p-3 sm:p-6" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => {
              if (!deleteLoading) {
                setDeleteModalOpen(false);
                setUserToDelete(null);
                setDeleteAdminPassword("");
                setDeleteError(null);
              }
            }}
          />
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-rose-100 bg-rose-50/60 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 shadow-2xs">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950">Zmazať používateľa</h3>
                  <p className="text-xs font-semibold text-rose-600">Trvalé a nevratné vymazanie</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => {
                  setDeleteModalOpen(false);
                  setUserToDelete(null);
                  setDeleteAdminPassword("");
                  setDeleteError(null);
                }}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-50 cursor-pointer shadow-2xs"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleDeleteUser} className="space-y-4 p-5 overflow-y-auto">
              {/* User Info Card */}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5">
                <TennisBallAvatar name={userToDelete.name} className="h-10 w-10 rounded-xl" textSize="text-xs" />
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-bold text-slate-900">{userToDelete.name}</strong>
                  <span className="block truncate text-xs text-slate-500">{userToDelete.email}</span>
                </div>
              </div>

              {/* Booking count warning notice */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    {userToDelete.bookingsCount > 0
                      ? `Používateľ má ${userToDelete.bookingsCount} ${userToDelete.bookingsCount === 1
                        ? "aktívnu/evidovanú rezerváciu"
                        : userToDelete.bookingsCount >= 2 && userToDelete.bookingsCount <= 4
                          ? "aktívne/evidované rezervácie"
                          : "aktívnych/evidovaných rezervácií"
                      }`
                      : "Používateľ nemá žiadne rezervácie"}
                  </span>
                </div>
                <p className="text-amber-800 leading-relaxed">
                  {userToDelete.bookingsCount > 0
                    ? "Zmazaním tohto používateľa sa natrvalo odstránia všetky jeho rezervácie, kreditná peňaženka a história transakcií."
                    : "Zmazaním tohto používateľa sa natrvalo odstráni jeho profil a kreditná peňaženka."}
                </p>
                <p className="font-bold text-rose-700 text-[11px] pt-1 border-t border-amber-200/60">
                  ⚠️ Táto akcia je nezvratná a dáta nemožno obnoviť.
                </p>
              </div>

              {/* Admin password input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Vaše prihlasovacie heslo administrátora <span className="text-rose-600">*</span>
                </label>
                <p className="text-[11px] text-slate-500">
                  Pre overenie vašej identity zadajte heslo, ktorým ste sa prihlásili do systému.
                </p>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showDeletePassword ? "text" : "password"}
                    required
                    value={deleteAdminPassword}
                    onChange={(e) => setDeleteAdminPassword(e.target.value)}
                    placeholder="Vaše administrátorské heslo"
                    autoFocus
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-10 py-2.5 text-sm text-slate-900 outline-none transition focus:border-rose-500 focus:bg-white focus:ring-4 focus:ring-rose-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDeletePassword(!showDeletePassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showDeletePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Error box */}
              {deleteError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 flex items-start gap-2">
                  <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{deleteError}</span>
                </div>
              )}

              {/* Footer actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={deleteLoading}
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setUserToDelete(null);
                    setDeleteAdminPassword("");
                    setDeleteError(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  Zrušiť
                </button>
                <button
                  type="submit"
                  disabled={deleteLoading || !deleteAdminPassword.trim()}
                  className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 cursor-pointer transition"
                >
                  {deleteLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Mazanie používateľa...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      <span>Potvrdiť a zmazať</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
