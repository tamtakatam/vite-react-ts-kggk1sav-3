import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  History,
  Trophy,
  Heart,
  ArrowRightLeft,
  Trash2,
  Lock,
  LogOut,
  PiggyBank,
  Calendar,
  AlertTriangle,
  CloudLightning,
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  User,
} from 'firebase/auth';

// ▼▼▼ Step 1でメモしたあなたのFirebaseの設定値に書き換えてください ▼▼▼
const firebaseConfig = {
  apiKey: 'AIzaSyCoOa7xtUoDIgC7S2-jJAtT97accqpXhr0',
  authDomain: 'allowance-masakatsu.firebaseapp.com',
  projectId: 'allowance-masakatsu',
  storageBucket: 'allowance-masakatsu.firebasestorage.app',
  messagingSenderId: '160236458658',
  appId: '1:160236458658:web:3ab2738fdeb8bff0ddbdfb',
};
// ▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲

const appId = 'my-family-allowance';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- 以下、アプリのロジック ---
interface Transaction {
  id: string;
  date: string;
  monthKey: string;
  childId: string;
  type: 'help' | 'challenge' | 'exchange';
  amount: number;
  memo: string;
  by: string;
  isDeleted: boolean;
}

interface Child {
  id: string;
  name: string;
  color: string;
}

const POINT_RATE = 50;
const PARENT_PIN = '0000';

const CHILDREN: Child[] = [
  { id: 'soma', name: '聡真くん', color: 'bg-blue-500' },
  { id: 'yuma', name: '優真くん', color: 'bg-green-500' },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [currentChildId, setCurrentChildId] = useState<string>(CHILDREN[0].id);
  const [isParentMode, setIsParentMode] = useState<boolean>(false);
  const [showPinInput, setShowPinInput] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'dashboard' | 'history'>(
    'dashboard'
  );
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [addType, setAddType] = useState<'help' | 'challenge'>('help');
  const [inputAmount, setInputAmount] = useState<string>('1');
  const [inputMemo, setInputMemo] = useState<string>('');

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    message: string;
    actionType: 'exchange' | 'delete' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    message: '',
    actionType: 'info',
    onConfirm: () => {},
  });

  useEffect(() => {
    signInAnonymously(auth).catch((error) =>
      console.error('Auth error:', error)
    );
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const collectionRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'transactions'
    );
    const unsubscribe = onSnapshot(collectionRef, (snapshot) => {
      const loadedData = snapshot.docs.map(
        (doc) => ({ id: doc.id, ...doc.data() } as Transaction)
      );
      loadedData.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      setTransactions(loadedData);
    });
    return () => unsubscribe();
  }, [user]);

  // Helpers
  const formatYen = (pt: number) => (pt * POINT_RATE).toLocaleString();
  const getCurrentMonthKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const getMonthDisplay = (dateString: string) => {
    const d = new Date(dateString);
    return `${d.getFullYear()}年${d.getMonth() + 1}月`;
  };

  const currentMonthKey = getCurrentMonthKey();
  const activeTransactions = useMemo(
    () =>
      transactions.filter((t) => !t.isDeleted && t.childId === currentChildId),
    [transactions, currentChildId]
  );
  const currentMonthTransactions = useMemo(
    () => activeTransactions.filter((t) => t.monthKey === currentMonthKey),
    [activeTransactions, currentMonthKey]
  );
  const totalPt = useMemo(
    () => currentMonthTransactions.reduce((sum, t) => sum + t.amount, 0),
    [currentMonthTransactions]
  );
  const helpPt = useMemo(
    () =>
      currentMonthTransactions
        .filter((t) => t.type === 'help')
        .reduce((sum, t) => sum + t.amount, 0),
    [currentMonthTransactions]
  );
  const challengePt = useMemo(
    () =>
      currentMonthTransactions
        .filter((t) => t.type === 'challenge')
        .reduce((sum, t) => sum + t.amount, 0),
    [currentMonthTransactions]
  );

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === PARENT_PIN) {
      setIsParentMode(true);
      setShowPinInput(false);
      setPinInput('');
    } else {
      setConfirmModal({
        isOpen: true,
        message: 'PINコードが違います',
        actionType: 'info',
        onConfirm: () =>
          setConfirmModal((prev) => ({ ...prev, isOpen: false })),
      });
      setPinInput('');
    }
  };

  const handleAddTransaction = async () => {
    if (!user) return;
    const amount = parseInt(inputAmount);
    if (isNaN(amount) || amount === 0) return;
    try {
      await addDoc(
        collection(db, 'artifacts', appId, 'public', 'data', 'transactions'),
        {
          date: new Date().toISOString(),
          monthKey: getCurrentMonthKey(),
          childId: currentChildId,
          type: addType,
          amount: amount,
          memo: inputMemo || (addType === 'help' ? 'お手伝い' : 'チャレンジ'),
          by: isParentMode ? '親' : '自分',
          isDeleted: false,
          timestamp: serverTimestamp(),
        }
      );
      setShowAddModal(false);
      setInputAmount('1');
      setInputMemo('');
    } catch (e) {
      alert('保存に失敗しました');
    }
  };

  const openExchangeConfirm = () => {
    if (totalPt <= 0) return;
    setConfirmModal({
      isOpen: true,
      message: `${totalPt}pt (${formatYen(
        totalPt
      )}円) をお小遣いに交換して残高を0にしますか？`,
      actionType: 'exchange',
      onConfirm: async () => {
        if (!user) return;
        await addDoc(
          collection(db, 'artifacts', appId, 'public', 'data', 'transactions'),
          {
            date: new Date().toISOString(),
            monthKey: getCurrentMonthKey(),
            childId: currentChildId,
            type: 'exchange',
            amount: -totalPt,
            memo: `${currentMonthKey.split('-')[1]}月分お小遣い交換`,
            by: '親',
            isDeleted: false,
            timestamp: serverTimestamp(),
          }
        );
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const openDeleteConfirm = (id: string) => {
    setConfirmModal({
      isOpen: true,
      message: 'この履歴を取り消してもよろしいですか？',
      actionType: 'delete',
      onConfirm: async () => {
        if (!user) return;
        await updateDoc(
          doc(db, 'artifacts', appId, 'public', 'data', 'transactions', id),
          { isDeleted: true }
        );
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const currentChild =
    CHILDREN.find((c) => c.id === currentChildId) || CHILDREN[0];

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans pb-24">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-md mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PiggyBank className="text-indigo-500" />
            <span className="font-bold text-lg">おこづかい帳</span>
            {user ? (
              <CloudLightning size={14} className="text-green-500" />
            ) : (
              <CloudLightning size={14} className="text-gray-300" />
            )}
          </div>
          <button
            onClick={() =>
              isParentMode ? setIsParentMode(false) : setShowPinInput(true)
            }
            className={`flex items-center gap-1 text-xs px-3 py-1 rounded-full border ${
              isParentMode
                ? 'bg-indigo-100 text-indigo-700 border-indigo-200'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {isParentMode ? <LogOut size={14} /> : <Lock size={14} />}
            {isParentMode ? '親モード中' : '閲覧モード'}
          </button>
        </div>
        <div className="max-w-md mx-auto px-4 pb-2 flex gap-2">
          {CHILDREN.map((child) => (
            <button
              key={child.id}
              onClick={() => setCurrentChildId(child.id)}
              className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${
                currentChildId === child.id
                  ? `${child.color} text-white shadow-md`
                  : 'bg-white text-gray-400 border'
              }`}
            >
              {child.name}
            </button>
          ))}
        </div>
      </header>
      <main className="max-w-md mx-auto p-4 space-y-6">
        {activeTab === 'dashboard' && (
          <>
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 relative overflow-hidden">
              <div
                className={`absolute top-0 left-0 w-2 h-full ${currentChild.color}`}
              ></div>
              <div className="flex justify-between items-start mb-2">
                <span className="text-gray-500 font-bold flex items-center gap-1">
                  <Calendar size={16} />{' '}
                  {getMonthDisplay(new Date().toISOString())}
                </span>
                <span className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded">
                  1pt = {POINT_RATE}円
                </span>
              </div>
              <div className="text-center py-4">
                <div className="text-5xl font-bold text-indigo-900 mb-1 tracking-tight">
                  {totalPt}
                  <span className="text-xl ml-1 text-gray-400">pt</span>
                </div>
                <div className="text-xl font-bold text-gray-500">
                  ¥ {formatYen(totalPt)}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-100">
                <div className="text-center">
                  <div className="text-xs text-gray-400 mb-1">お手伝い</div>
                  <div className="font-bold text-green-600">+{helpPt}</div>
                </div>
                <div className="text-center">
                  <div className="text-xs text-gray-400 mb-1">チャレンジ</div>
                  <div className="font-bold text-orange-600">
                    +{challengePt}
                  </div>
                </div>
              </div>
            </div>
            {isParentMode ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => {
                    setAddType('help');
                    setShowAddModal(true);
                  }}
                  className="bg-white p-4 rounded-xl border border-green-100 shadow-sm flex flex-col items-center gap-2 active:scale-95 transition-transform"
                >
                  <div className="p-3 bg-green-100 rounded-full text-green-600">
                    <Heart size={24} />
                  </div>
                  <span className="font-bold text-gray-700">お手伝い</span>
                </button>
                <button
                  onClick={() => {
                    setAddType('challenge');
                    setShowAddModal(true);
                  }}
                  className="bg-white p-4 rounded-xl border border-orange-100 shadow-sm flex flex-col items-center gap-2 active:scale-95 transition-transform"
                >
                  <div className="p-3 bg-orange-100 rounded-full text-orange-600">
                    <Trophy size={24} />
                  </div>
                  <span className="font-bold text-gray-700">チャレンジ</span>
                </button>
                <button
                  onClick={openExchangeConfirm}
                  disabled={totalPt <= 0}
                  className={`col-span-2 p-4 rounded-xl shadow-sm flex items-center justify-center gap-2 font-bold transition-all ${
                    totalPt > 0
                      ? 'bg-indigo-600 text-white shadow-indigo-200 active:scale-95'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  <ArrowRightLeft size={20} />
                  今月のお小遣いと交換する
                </button>
              </div>
            ) : (
              <div className="text-center p-8 text-gray-400 bg-white rounded-xl border border-dashed">
                <Lock className="mx-auto mb-2 opacity-50" />
                <p className="text-sm">
                  ポイントの追加・交換は
                  <br />
                  親モードで行います
                </p>
              </div>
            )}
            <div className="mt-2">
              <div className="flex justify-between items-center mb-3 px-1">
                <h3 className="font-bold text-gray-700">最近の履歴</h3>
                <button
                  onClick={() => setActiveTab('history')}
                  className="text-sm text-indigo-600 font-bold"
                >
                  すべて見る
                </button>
              </div>
              <div className="space-y-2">
                {activeTransactions.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm flex justify-between items-center"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${
                          t.type === 'exchange'
                            ? 'bg-red-100 text-red-500'
                            : t.type === 'help'
                            ? 'bg-green-100 text-green-500'
                            : 'bg-orange-100 text-orange-500'
                        }`}
                      >
                        {t.type === 'exchange' ? (
                          <ArrowRightLeft size={16} />
                        ) : t.type === 'help' ? (
                          <Heart size={16} />
                        ) : (
                          <Trophy size={16} />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-sm text-gray-800">
                          {t.memo}
                        </div>
                        <div className="text-xs text-gray-400">
                          {new Date(t.date).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`font-bold ${
                        t.amount < 0 ? 'text-red-500' : 'text-gray-800'
                      }`}
                    >
                      {t.amount > 0 ? '+' : ''}
                      {t.amount}pt
                    </div>
                  </div>
                ))}
                {activeTransactions.length === 0 && (
                  <p className="text-center text-gray-400 text-sm py-4">
                    {user ? '履歴はまだありません' : '接続中...'}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
        {activeTab === 'history' && (
          <div className="space-y-2">
            <h3 className="font-bold text-gray-700 mb-4">
              全履歴 ({activeTransactions.length}件)
            </h3>
            {activeTransactions.length === 0 && (
              <div className="text-center py-10 text-gray-400">
                {user ? 'まだ履歴がありません' : '接続中...'}
              </div>
            )}
            {activeTransactions.map((t) => (
              <div
                key={t.id}
                className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm flex justify-between items-center animate-fade-in"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-full ${
                      t.type === 'exchange'
                        ? 'bg-red-100 text-red-500'
                        : t.type === 'help'
                        ? 'bg-green-100 text-green-500'
                        : 'bg-orange-100 text-orange-500'
                    }`}
                  >
                    {t.type === 'exchange' ? (
                      <ArrowRightLeft size={16} />
                    ) : t.type === 'help' ? (
                      <Heart size={16} />
                    ) : (
                      <Trophy size={16} />
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-sm text-gray-800">
                      {t.memo}
                    </div>
                    <div className="text-xs text-gray-400 flex gap-2">
                      <span>{new Date(t.date).toLocaleString()}</span>
                      <span>by {t.by}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div
                    className={`font-bold ${
                      t.amount < 0 ? 'text-red-500' : 'text-gray-800'
                    }`}
                  >
                    {t.amount > 0 ? '+' : ''}
                    {t.amount}pt
                  </div>
                  {isParentMode && (
                    <button
                      onClick={() => openDeleteConfirm(t.id)}
                      className="text-gray-300 hover:text-red-500 p-1"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <nav className="fixed bottom-0 w-full bg-white border-t border-gray-200 safe-area-bottom z-30">
        <div className="max-w-md mx-auto flex justify-around">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`flex-1 py-3 flex flex-col items-center text-xs font-bold ${
              activeTab === 'dashboard' ? 'text-indigo-600' : 'text-gray-400'
            }`}
          >
            <Users size={20} className="mb-1" />
            ホーム
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-3 flex flex-col items-center text-xs font-bold ${
              activeTab === 'history' ? 'text-indigo-600' : 'text-gray-400'
            }`}
          >
            <History size={20} className="mb-1" />
            りれき
          </button>
        </div>
      </nav>
      {showPinInput && (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-90 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm">
            <h2 className="text-xl font-bold mb-4 text-center">
              親モード PIN入力
            </h2>
            <form onSubmit={handlePinSubmit}>
              <input
                type="password"
                inputMode="numeric"
                className="w-full text-center text-2xl p-2 border rounded-lg mb-4"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="****"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinInput(false)}
                  className="flex-1 py-3 bg-gray-200 rounded-lg font-bold"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-indigo-600 text-white rounded-lg font-bold"
                >
                  解除
                </button>
              </div>
              <p className="text-xs text-gray-400 text-center mt-4">
                初期PIN: 0000
              </p>
            </form>
          </div>
        </div>
      )}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-xl transform transition-all scale-100">
            <div className="flex flex-col items-center text-center mb-6">
              {confirmModal.actionType === 'delete' && (
                <div className="p-3 bg-red-100 rounded-full text-red-500 mb-3">
                  <Trash2 size={32} />
                </div>
              )}
              {confirmModal.actionType === 'exchange' && (
                <div className="p-3 bg-indigo-100 rounded-full text-indigo-500 mb-3">
                  <ArrowRightLeft size={32} />
                </div>
              )}
              {confirmModal.actionType === 'info' && (
                <div className="p-3 bg-gray-100 rounded-full text-gray-500 mb-3">
                  <AlertTriangle size={32} />
                </div>
              )}
              <h3 className="text-lg font-bold text-gray-800">
                {confirmModal.actionType === 'info' ? 'お知らせ' : '確認'}
              </h3>
              <p className="text-gray-600 mt-2">{confirmModal.message}</p>
            </div>
            <div className="flex gap-3">
              {confirmModal.actionType !== 'info' && (
                <button
                  onClick={() =>
                    setConfirmModal((prev) => ({ ...prev, isOpen: false }))
                  }
                  className="flex-1 py-3 bg-gray-100 text-gray-600 rounded-xl font-bold"
                >
                  キャンセル
                </button>
              )}
              <button
                onClick={confirmModal.onConfirm}
                className={`flex-1 py-3 text-white rounded-xl font-bold ${
                  confirmModal.actionType === 'delete'
                    ? 'bg-red-500'
                    : confirmModal.actionType === 'info'
                    ? 'bg-indigo-600'
                    : 'bg-indigo-600'
                }`}
              >
                {confirmModal.actionType === 'delete' ? '削除する' : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-40">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
              {addType === 'help' ? (
                <HandHeart className="text-green-500" />
              ) : (
                <Trophy className="text-orange-500" />
              )}
              {addType === 'help' ? 'お手伝い' : 'チャレンジ'}を追加
            </h3>
            <div className="mb-4">
              <label className="block text-sm font-bold text-gray-500 mb-1">
                ポイント数
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 5, 10].map((num) => (
                  <button
                    key={num}
                    onClick={() => setInputAmount(num.toString())}
                    className={`flex-1 py-2 rounded-lg font-bold border ${
                      inputAmount === num.toString()
                        ? 'bg-indigo-100 border-indigo-500 text-indigo-700'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <input
                type="number"
                value={inputAmount}
                onChange={(e) => setInputAmount(e.target.value)}
                className="w-full mt-2 p-3 border rounded-lg text-xl font-bold text-center"
              />
            </div>
            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-500 mb-1">
                メモ（任意）
              </label>
              <input
                type="text"
                placeholder={
                  addType === 'help' ? '例：皿洗い' : '例：九九チャレンジ'
                }
                value={inputMemo}
                onChange={(e) => setInputMemo(e.target.value)}
                className="w-full p-3 border rounded-lg"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="flex-1 py-3 font-bold text-gray-500 bg-gray-100 rounded-xl"
              >
                やめる
              </button>
              <button
                onClick={handleAddTransaction}
                className={`flex-1 py-3 font-bold text-white rounded-xl shadow-lg ${
                  addType === 'help' ? 'bg-green-500' : 'bg-orange-500'
                }`}
              >
                追加する
              </button>
            </div>
          </div>
        </div>
      )}
      <style>{`.safe-area-bottom { padding-bottom: env(safe-area-inset-bottom); } @keyframes slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } } .animate-slide-up { animation: slide-up 0.3s cubic-bezier(0.16, 1, 0.3, 1); } .animate-fade-in { animation: fade-in 0.2s ease-out; } @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }`}</style>
    </div>
  );
}
