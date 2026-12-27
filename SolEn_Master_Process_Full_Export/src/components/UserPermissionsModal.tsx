import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  Edit3,
  Eye,
  EyeOff,
  UserPlus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Building2,
  LogOut,
  Search,
  Crown,
  KeyRound,
  User as UserIcon,
  ArrowRightLeft,
} from 'lucide-react';
import { useAuth, UserRole, AppUserAccount } from '../context/AuthContext';

interface UserPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEPARTMENT_OPTIONS = [
  'Business Development (BD)',
  'Business Analyst (BA)',
  'Sale Manager',
  'Marketing',
  'Procurement',
  'Admission Operation',
  'SolEn Operation',
  'Accounting & Finance',
  'HR & Admin',
  'Corporate MD',
  'Operation MD',
  'Management / Master Admin',
];

export const UserPermissionsModal: React.FC<UserPermissionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    user,
    role,
    isAdmin,
    userDepartment,
    userAccounts,
    upsertUserAccount,
    updateAccountRole,
    updateAccountCredentials,
    deleteUserAccount,
    signOutUser,
    forceSyncAllSectionsToOrg,
  } = useAuth();

  // Sub-modal state for Adding / Editing a User (User, Password, Name, Dept, Role)
  const [isUserFormOpen, setIsUserFormOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | undefined>(undefined);
  const [isEditingPrimaryMaster, setIsEditingPrimaryMaster] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState(DEPARTMENT_OPTIONS[0]);
  const [selectedRole, setSelectedRole] = useState<UserRole>('editor');

  // Inline quick edit for User + Password directly in table or for current user
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [inlineUsernameInput, setInlineUsernameInput] = useState('');
  const [inlinePasswordInput, setInlinePasswordInput] = useState('');

  const [accountToDelete, setAccountToDelete] = useState<AppUserAccount | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !isAdmin) return null;

  const openAddUserModal = () => {
    setEditingAccountId(undefined);
    setIsEditingPrimaryMaster(false);
    setUsername('');
    setPassword('');
    setDisplayName('');
    setDepartment(DEPARTMENT_OPTIONS[0]);
    setSelectedRole('editor');
    setIsUserFormOpen(true);
  };

  const openEditUserModal = (acc: AppUserAccount) => {
    setEditingAccountId(acc.id);
    setIsEditingPrimaryMaster(Boolean(acc.isMasterAdmin && acc.id === 'acc_master_admin'));
    setUsername(acc.username);
    setPassword(acc.password);
    setDisplayName(acc.displayName);
    setDepartment(acc.department);
    setSelectedRole(acc.role);
    setIsUserFormOpen(true);
  };

  const handleCreateOrUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!username.trim() || !password.trim()) {
      setStatusMessage({
        type: 'error',
        text: 'กรุณากรอกรหัสผู้ใช้ (User) และรหัสผ่าน (Password) ให้ครบถ้วน',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await upsertUserAccount(
        username,
        password,
        displayName || username.trim(),
        department,
        selectedRole,
        editingAccountId
      );
      setStatusMessage({
        type: 'success',
        text: `${editingAccountId ? 'อัปเดตข้อมูล' : 'เพิ่ม'}ผู้ใช้ "${username.trim()}" (ทั้ง User / Password และสิทธิ์) เรียบร้อยแล้ว`,
      });
      setIsUserFormOpen(false);
      setEditingAccountId(undefined);
      setUsername('');
      setPassword('');
      setDisplayName('');
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกผู้ใช้',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (acc: AppUserAccount, newRole: UserRole) => {
    setStatusMessage(null);
    try {
      await updateAccountRole(acc.id, newRole);
      setStatusMessage({
        type: 'success',
        text: `เปลี่ยนระดับสิทธิ์ของ "${acc.username}" เป็น "${
          newRole === 'admin'
            ? 'Master Admin'
            : newRole === 'editor'
            ? 'Editor (แก้ไขได้)'
            : 'Viewer (ดูอย่างเดียว)'
        }" สำเร็จ`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสิทธิ์ได้',
      });
    }
  };

  const handleSaveInlineCredentials = async (accId: string) => {
    setStatusMessage(null);
    try {
      await updateAccountCredentials(accId, inlineUsernameInput, inlinePasswordInput);
      setInlineEditingId(null);
      setStatusMessage({
        type: 'success',
        text: `เปลี่ยนรหัสผู้ใช้งานเป็น "${inlineUsernameInput.trim()}" และอัปเดตรหัสผ่านเรียบร้อยแล้ว`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยน User / Password ได้',
      });
    }
  };

  const handleDeleteUser = async (acc: AppUserAccount) => {
    setStatusMessage(null);
    try {
      await deleteUserAccount(acc.id);
      setStatusMessage({
        type: 'success',
        text: `ลบบัญชีผู้ใช้ "${acc.displayName || acc.username}" (${acc.username}) ออกจากระบบแล้ว`,
      });
      setAccountToDelete(null);
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบผู้ใช้ได้',
      });
    }
  };

  const filteredAccounts = userAccounts.filter((acc) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      acc.username.toLowerCase().includes(q) ||
      acc.displayName.toLowerCase().includes(q) ||
      acc.department.toLowerCase().includes(q) ||
      acc.role.toLowerCase().includes(q)
    );
  });

  const currentAccountObj = userAccounts.find((a) => a.id === user?.id);

  const getRoleBadge = (r: UserRole, isMaster?: boolean) => {
    if (r === 'admin' || isMaster) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-300">
          <Crown className="w-3 h-3 text-indigo-600" />
          <span>Master Admin</span>
        </span>
      );
    }
    if (r === 'editor') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <Edit3 className="w-3 h-3 text-emerald-600" />
          <span>Editor (แก้ไขได้)</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
        <Eye className="w-3 h-3 text-slate-500" />
        <span>Viewer (ดูอย่างเดียว)</span>
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 select-none">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight">
                จัดการผู้ใช้งานและตั้งค่าสิทธิ์ (Master Admin Role Settings)
              </h2>
              <p className="text-xs text-slate-400">
                สามารถแก้ไขได้ทั้งรหัส User, Password และกำหนดสิทธิ์ว่าใครแก้ไขผังงานได้ (Editor) หรือดูอย่างเดียว (Viewer)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Account Bar */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white font-black flex items-center justify-center text-sm shadow-xs">
              {user?.username ? user.username.slice(0, 2).toUpperCase() : 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900">
                  {user?.displayName || 'ผู้ใช้งาน'}
                </span>
                <span className="text-xs font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                  User: <strong>{user?.username}</strong>
                </span>
                {getRoleBadge(role, user?.isMasterAdmin)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{userDepartment}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <button
                onClick={async () => {
                  setStatusMessage(null);
                  const ok = await forceSyncAllSectionsToOrg();
                  setStatusMessage({
                    type: ok ? 'success' : 'error',
                    text: ok
                      ? 'ซิงก์ข้อมูลผังงานทั้ง 6 Sections (C&I และ Residential) และรายชื่อผู้ใช้/รหัสผ่านทั้งหมดขึ้นระบบกลางองค์กรเรียบร้อยแล้ว!'
                      : 'เกิดข้อผิดพลาดในการซิงก์ข้อมูลขึ้นระบบกลาง',
                  });
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                title="อัปเดตข้อมูลผังงานทั้ง 6 Sections (C&I และ Residential) และรายชื่อผู้ใช้ทั้งหมดให้ทุกเครื่องในองค์กรเห็นตรงกันทันที"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>ซิงก์ข้อมูลทั้งองค์กรทันที</span>
              </button>
            )}
            {currentAccountObj && isAdmin && (
              <button
                onClick={() => openEditUserModal(currentAccountObj)}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="เปลี่ยนรหัส User และ Password ของบัญชีคุณ"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>เปลี่ยน User / Password ของฉัน</span>
              </button>
            )}
            <button
              onClick={() => {
                signOutUser();
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ (Logout)</span>
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {statusMessage && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{statusMessage.text}</span>
              </div>
              <button
                onClick={() => setStatusMessage(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isAdmin ? (
            <div className="space-y-4">
              {/* Top Action Bar: Title + Search + Add User Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    รายชื่อบัญชีผู้ใช้งานทั้งหมด ({filteredAccounts.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    สามารถกด "เปลี่ยน User/Pass" หรือกดไอคอนดินสอเพื่อแก้ไขได้ทั้ง User, Password และ Role
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="relative w-56 sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="ค้นหา User, ชื่อ, แผนก..."
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <button
                    id="btn-open-add-user-modal"
                    onClick={openAddUserModal}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>เพิ่มผู้ใช้งานใหม่</span>
                  </button>
                </div>
              </div>

              {/* User Accounts Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                      <th className="py-3 px-4">ชื่อผู้ใช้งาน & แผนก</th>
                      <th className="py-3 px-4">รหัส User & Password</th>
                      <th className="py-3 px-4">กำหนดสิทธิ์ (Permission)</th>
                      <th className="py-3 px-4 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredAccounts.map((acc) => {
                      const isPrimaryMaster = Boolean(
                        acc.isMasterAdmin && acc.id === 'acc_master_admin'
                      );
                      const isCurrent = user?.id === acc.id;
                      const showPass = Boolean(visiblePasswords[acc.id]);

                      return (
                        <tr
                          key={acc.id}
                          className={isCurrent ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 font-bold text-slate-900">
                              <span>{acc.displayName}</span>
                              {isCurrent && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 font-bold">
                                  กำลังใช้งาน
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {acc.department}
                            </div>
                          </td>

                          <td className="py-3 px-4 font-mono">
                            {inlineEditingId === acc.id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  value={inlineUsernameInput}
                                  onChange={(e) => setInlineUsernameInput(e.target.value)}
                                  placeholder="รหัส User ใหม่"
                                  className="w-28 px-2 py-1 text-xs border border-blue-400 rounded-lg bg-white text-slate-900"
                                />
                                <input
                                  type="text"
                                  value={inlinePasswordInput}
                                  onChange={(e) => setInlinePasswordInput(e.target.value)}
                                  placeholder="รหัสผ่านใหม่"
                                  className="w-28 px-2 py-1 text-xs border border-blue-400 rounded-lg bg-white text-slate-900"
                                />
                                <button
                                  onClick={() => handleSaveInlineCredentials(acc.id)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-sans font-bold cursor-pointer"
                                >
                                  บันทึก
                                </button>
                                <button
                                  onClick={() => setInlineEditingId(null)}
                                  className="px-2 py-1 text-slate-500 hover:text-slate-700 text-[10px] font-sans cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <div className="text-[11px] text-slate-600">
                                  User: <strong className="text-slate-900">{acc.username}</strong>
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                                  <span>Pass:</span>
                                  <span className="text-slate-800 font-semibold">
                                    {showPass ? acc.password : '••••••••'}
                                  </span>
                                  <button
                                    onClick={() =>
                                      setVisiblePasswords((p) => ({
                                        ...p,
                                        [acc.id]: !p[acc.id],
                                      }))
                                    }
                                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                    title={showPass ? 'ซ่อนรหัสผ่าน' : 'ดูรหัสผ่าน'}
                                  >
                                    {showPass ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => {
                                      setInlineEditingId(acc.id);
                                      setInlineUsernameInput(acc.username);
                                      setInlinePasswordInput(acc.password);
                                    }}
                                    className="text-[10px] font-sans font-bold text-blue-600 hover:underline ml-1 cursor-pointer"
                                  >
                                    เปลี่ยน User/Pass
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            {isPrimaryMaster ? (
                              getRoleBadge('admin', true)
                            ) : (
                              <select
                                value={acc.role}
                                onChange={(e) =>
                                  handleRoleChange(acc, e.target.value as UserRole)
                                }
                                className={`px-2.5 py-1 text-xs font-bold rounded-xl border focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${
                                  acc.role === 'admin'
                                    ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                                    : acc.role === 'editor'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-slate-100 text-slate-700 border-slate-300'
                                }`}
                              >
                                <option value="editor">Editor (แก้ไขได้)</option>
                                <option value="viewer">Viewer (ดูอย่างเดียว)</option>
                                <option value="admin">Master Admin</option>
                              </select>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => openEditUserModal(acc)}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                title="แก้ไข User, Password และข้อมูลผู้ใช้นี้"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {!isPrimaryMaster && (
                                <button
                                  onClick={() => setAccountToDelete(acc)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="ลบผู้ใช้งานนี้"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Non-Admin View (Editor / Viewer) */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 space-y-1">
                  <div className="font-bold text-sm">
                    คุณกำลังใช้งานในสิทธิ์:{' '}
                    {role === 'editor'
                      ? 'Editor (สามารถแก้ไขผังงานได้)'
                      : 'Viewer (ดูผังงานได้อย่างเดียว)'}
                  </div>
                  <p>
                    เฉพาะบัญชี <strong>Master Admin</strong> เท่านั้นที่สามารถเพิ่มผู้ใช้งาน ตั้งรหัสผ่าน
                    และเปลี่ยนระดับสิทธิ์ (Role Permission) ของผู้ใช้งานในระบบได้
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
                      <th className="py-3 px-4">ความสามารถในระบบ</th>
                      <th className="py-3 px-4 text-center">Viewer (ดูอย่างเดียว)</th>
                      <th className="py-3 px-4 text-center">Editor (แก้ไขได้)</th>
                      <th className="py-3 px-4 text-center">Master Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        เปิดดูผังงานทั้ง 5 Sections, ค้นหา และจำลองโฟลว์ (Walkthrough)
                      </td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        แก้ไขรายละเอียด Node ที่จำเป็น (ชื่อขั้นตอน, SLA, คำอธิบาย, เงื่อนไข, เอกสาร, เครื่องมือ)
                      </td>
                      <td className="py-3 px-4 text-center text-rose-500 font-bold">✕ ล็อก</td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        จัดการโครงสร้างผังงาน (เพิ่ม/ลบโหนด, เชื่อมเส้น, ย้าย Swimlane) และจัดการบัญชีผู้ใช้
                      </td>
                      <td className="py-3 px-4 text-center text-rose-500 font-bold">✕ ล็อก</td>
                      <td className="py-3 px-4 text-center text-rose-500 font-bold">✕ ล็อก</td>
                      <td className="py-3 px-4 text-center text-emerald-600 font-bold">✓ ได้</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            สามารถแก้ไขได้ทั้งรหัส User และ Password ของทุกบัญชี (รวมถึง Master Admin)
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>

      {/* Dedicated Popup Modal for Adding / Editing a User (Both User & Password editable) */}
      {isUserFormOpen && isAdmin && (
        <div className="fixed inset-0 z-60 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-600 text-white">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black">
                    {editingAccountId
                      ? 'แก้ไขรหัส User / Password และข้อมูลผู้ใช้'
                      : 'เพิ่มผู้ใช้งานใหม่ (Add New User)'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    กำหนดรหัสผู้ใช้งาน (User), รหัสผ่าน (Password) และระดับสิทธิ์
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsUserFormOpen(false)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrUpdateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  รหัสผู้ใช้งาน (User) *
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="เช่น admin, cs01, somchai"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  รหัสผ่าน (Password) *
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="ตั้งรหัสผ่านสำหรับเข้าใช้งาน"
                    className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ชื่อ-นามสกุล / ชื่อเรียก
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="เช่น คุณสมชาย (CS Team)"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ทีม / แผนก (Department)
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900"
                  >
                    {!DEPARTMENT_OPTIONS.includes(department) && department && (
                      <option value={department}>{department}</option>
                    )}
                    {DEPARTMENT_OPTIONS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ระดับสิทธิ์ (Permission Role) *
                </label>
                <select
                  value={selectedRole}
                  disabled={isEditingPrimaryMaster}
                  onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2.5 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 disabled:opacity-60"
                >
                  <option value="editor">Editor — แก้ไขผังงานได้</option>
                  <option value="viewer">Viewer — ดูผังงานได้อย่างเดียว</option>
                  <option value="admin">Master Admin — ผู้ดูแลระบบ</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUserFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deleting User Account */}
      {accountToDelete && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  ยืนยันการลบบัญชีผู้ใช้
                </h4>
                <p className="text-xs text-slate-500">
                  ต้องการลบบัญชีนี้ออกจากระบบใช่หรือไม่?
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-1.5">
              <div className="text-slate-800 font-bold">
                {accountToDelete.displayName || accountToDelete.username}
              </div>
              <div className="text-slate-500 font-mono text-[11px] flex items-center gap-2">
                <span>User: <strong>{accountToDelete.username}</strong></span>
                <span>•</span>
                <span>{accountToDelete.department}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => handleDeleteUser(accountToDelete)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer"
              >
                ยืนยันการลบ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
