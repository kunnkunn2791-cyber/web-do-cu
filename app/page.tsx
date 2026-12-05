"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";

const ZALO_PHONE = "0399279981";
const ADMIN_PIN = "9981";

interface SellItem {
  id: string;
  userId: string;
  tenDo: string;
  moTa: string;
  sdt: string;
  anhPreviews: string[];
  trangThai: "ChoThamDinh" | "DaCoGia";
  giaThamDinh?: number;
  thoiGian: string;
}

interface BuyItem {
  id: string;
  userId: string;
  monCanMua: string;
  nganSach: string;
  sdt: string;
  trangThai: "ChoPhanHoi" | "DaTraLoi";
  adminTraLoi?: string;
  thoiGian: string;
}

const MAU_SAN_PHAM_KHO: SellItem[] = [
  {
    id: "KHO-1001",
    userId: "SHOP",
    tenDo: "Laptop văn phòng zin đẹp (i5 Gen 8, RAM 16GB, SSD 512GB)",
    moTa: "Đã kiểm tra full chức năng, pin ổn định, tặng kèm sạc chuẩn.",
    sdt: ZALO_PHONE,
    anhPreviews: [],
    trangThai: "DaCoGia",
    giaThamDinh: 5200000,
    thoiGian: "Đã kiểm định",
  },
  {
    id: "KHO-1002",
    userId: "SHOP",
    tenDo: "Tai nghe chụp tai ANC chống ồn còn rất mới",
    moTa: "Đệm tai sạch sẽ, pin trâu, âm thanh cân bằng, đã test kỹ.",
    sdt: ZALO_PHONE,
    anhPreviews: [],
    trangThai: "DaCoGia",
    giaThamDinh: 1150000,
    thoiGian: "Đã kiểm định",
  },
];

function taoMaIdNgauNhien(): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const randomChar = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  return `KH-${randomNum}${randomChar}`;
}

function formatTien(so?: number): string {
  if (!so || so <= 0) return "Chờ báo giá";
  return so.toLocaleString("vi-VN") + " đ";
}

function taoLinkZalo(noiDung: string): string {
  return `https://zalo.me/${ZALO_PHONE}?text=${encodeURIComponent(noiDung)}`;
}

function nenAnhBase64(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 640;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.68));
      };
      if (typeof event.target?.result === "string") {
        img.src = event.target.result;
      } else {
        resolve("");
      }
    };
    reader.readAsDataURL(file);
  });
}

function mapSellRow(row: Record<string, unknown>): SellItem {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tenDo: String(row.ten_do),
    moTa: String(row.mo_ta || "Không ghi chú thêm"),
    sdt: String(row.sdt),
    anhPreviews: Array.isArray(row.anh_previews) ? (row.anh_previews as string[]) : [],
    trangThai: row.trang_thai === "DaCoGia" ? "DaCoGia" : "ChoThamDinh",
    giaThamDinh: typeof row.gia_tham_dinh === "number" ? row.gia_tham_dinh : undefined,
    thoiGian: String(row.thoi_gian),
  };
}

function mapBuyRow(row: Record<string, unknown>): BuyItem {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    monCanMua: String(row.mon_can_mua),
    nganSach: String(row.ngan_sach || "Thương lượng"),
    sdt: String(row.sdt),
    trangThai: row.trang_thai === "DaTraLoi" ? "DaTraLoi" : "ChoPhanHoi",
    adminTraLoi: typeof row.admin_tra_loi === "string" ? row.admin_tra_loi : undefined,
    thoiGian: String(row.thoi_gian),
  };
}

export default function Home() {
  const coSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  // Đồng hồ thời gian thực (chỉ chạy trên client)
  const [thoiGianThuc, setThoiGianThuc] = useState<Date | null>(null);

  // Quản lý ID khách
  const [userId, setUserId] = useState<string>("");
  const [nhapIdCu, setNhapIdCu] = useState<string>("");
  const [hienFormId, setHienFormId] = useState<boolean>(false);
  const [daCopyId, setDaCopyId] = useState<boolean>(false);

  // Box bên phải: 'ban' | 'mua'
  const [tab, setTab] = useState<"ban" | "mua">("ban");

  // Bộ lọc bảng tin sản phẩm bên trái
  const [tuKhoaLoc, setTuKhoaLoc] = useState<string>("");
  const [boLocBangTin, setBoLocBangTin] = useState<"tat_ca" | "co_gia" | "cua_toi">("tat_ca");

  // Form CẦN BÁN
  const [tenDo, setTenDo] = useState<string>("");
  const [moTa, setMoTa] = useState<string>("");
  const [sdtBan, setSdtBan] = useState<string>("");
  const [anhPreviews, setAnhPreviews] = useState<string[]>([]);

  // Form CẦN MUA
  const [monCanMua, setMonCanMua] = useState<string>("");
  const [nganSach, setNganSach] = useState<string>("");
  const [sdtMua, setSdtMua] = useState<string>("");

  // Kho dữ liệu chung
  const [tatCaDonBan, setTatCaDonBan] = useState<SellItem[]>([]);
  const [tatCaDonMua, setTatCaDonMua] = useState<BuyItem[]>([]);
  const [dangTai, setDangTai] = useState<boolean>(false);
  const [thongBao, setThongBao] = useState<string>("");

  // Cửa bí mật mở bằng khung đồng hồ
  const [hienHopMatKhau, setHienHopMatKhau] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>("");
  const [daXacThucAdmin, setDaXacThucAdmin] = useState<boolean>(false);
  const [adminTab, setAdminTab] = useState<"ban" | "mua">("ban");
  const [giaNhapAdmin, setGiaNhapAdmin] = useState<Record<string, string>>({});
  const [traLoiMuaAdmin, setTraLoiMuaAdmin] = useState<Record<string, string>>({});

  useEffect(() => {
    setThoiGianThuc(new Date());
    const timer = setInterval(() => setThoiGianThuc(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const luuLocalFallback = (sellList: SellItem[], buyList: BuyItem[]) => {
    try {
      localStorage.setItem("retrade_global_sell", JSON.stringify(sellList));
      localStorage.setItem("retrade_global_buy", JSON.stringify(buyList));
    } catch {
      // Bỏ qua nếu đầy localStorage
    }
  };

  const taiDuLieuChung = useCallback(async () => {
    setDangTai(true);
    try {
      if (coSupabase) {
        const [{ data: sellData }, { data: buyData }] = await Promise.all([
          supabase.from("sell_requests").select("*").order("created_at", { ascending: false }),
          supabase.from("buy_requests").select("*").order("created_at", { ascending: false }),
        ]);

        const mappedSell = sellData
          ? sellData.map((r) => mapSellRow(r as Record<string, unknown>))
          : [];
        const mappedBuy = buyData
          ? buyData.map((r) => mapBuyRow(r as Record<string, unknown>))
          : [];

        setTatCaDonBan(mappedSell);
        setTatCaDonMua(mappedBuy);
        luuLocalFallback(mappedSell, mappedBuy);
      } else {
        const savedSell = localStorage.getItem("retrade_global_sell");
        const savedBuy = localStorage.getItem("retrade_global_buy");
        setTatCaDonBan(savedSell ? JSON.parse(savedSell) : []);
        setTatCaDonMua(savedBuy ? JSON.parse(savedBuy) : []);
      }
    } catch {
      const savedSell = localStorage.getItem("retrade_global_sell");
      const savedBuy = localStorage.getItem("retrade_global_buy");
      setTatCaDonBan(savedSell ? JSON.parse(savedSell) : []);
      setTatCaDonMua(savedBuy ? JSON.parse(savedBuy) : []);
    } finally {
      setDangTai(false);
    }
  }, [coSupabase]);

  const taiSdtTheoId = (id: string) => {
    const savedSdt = localStorage.getItem(`retrade_sdt_${id}`) || "";
    setSdtBan(savedSdt);
    setSdtMua(savedSdt);
  };

  useEffect(() => {
    let currentId = localStorage.getItem("retrade_user_id");
    if (!currentId) {
      currentId = taoMaIdNgauNhien();
      localStorage.setItem("retrade_user_id", currentId);
    }
    setUserId(currentId);
    taiSdtTheoId(currentId);
    taiDuLieuChung();
  }, [taiDuLieuChung]);

  const xuLyChonAnh = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const selected = Array.from(files).slice(0, 4);
    const compressedList: string[] = [];
    for (const f of selected) {
      const b64 = await nenAnhBase64(f);
      if (b64) compressedList.push(b64);
    }
    setAnhPreviews((prev) => [...prev, ...compressedList].slice(0, 4));
  };

  const xoaAnhPreview = (index: number) => {
    setAnhPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const xuLyGui = async (e: React.FormEvent) => {
    e.preventDefault();
    setThongBao("");

    const now = new Date().toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    });

    if (tab === "ban") {
      if (!tenDo.trim() || !sdtBan.trim()) {
        setThongBao("Vui lòng nhập tên món đồ và số điện thoại / Zalo liên hệ.");
        return;
      }

      localStorage.setItem(`retrade_sdt_${userId}`, sdtBan.trim());

      const donMoi: SellItem = {
        id: "BAN-" + Math.floor(10000 + Math.random() * 90000),
        userId,
        tenDo: tenDo.trim(),
        moTa: moTa.trim() || "Không ghi chú thêm",
        sdt: sdtBan.trim(),
        anhPreviews,
        trangThai: "ChoThamDinh",
        thoiGian: now,
      };

      if (coSupabase) {
        const { error } = await supabase.from("sell_requests").insert({
          id: donMoi.id,
          user_id: donMoi.userId,
          ten_do: donMoi.tenDo,
          mo_ta: donMoi.moTa,
          sdt: donMoi.sdt,
          anh_previews: donMoi.anhPreviews,
          trang_thai: donMoi.trangThai,
          thoi_gian: donMoi.thoiGian,
        });
        if (error) {
          setThongBao("Lỗi lưu dữ liệu: " + error.message);
          return;
        }
      }

      const nextSell = [donMoi, ...tatCaDonBan];
      setTatCaDonBan(nextSell);
      luuLocalFallback(nextSell, tatCaDonMua);

      setTenDo("");
      setMoTa("");
      setAnhPreviews([]);
      setThongBao("Đã gửi đơn Cần Bán chờ thẩm định. Giá duyệt sẽ hiện trên bảng tin.");
    } else {
      if (!monCanMua.trim() || !sdtMua.trim()) {
        setThongBao("Vui lòng nhập món đồ cần mua và số điện thoại / Zalo của bạn.");
        return;
      }

      localStorage.setItem(`retrade_sdt_${userId}`, sdtMua.trim());

      const yeuCauMoi: BuyItem = {
        id: "MUA-" + Math.floor(10000 + Math.random() * 90000),
        userId,
        monCanMua: monCanMua.trim(),
        nganSach: nganSach.trim() || "Thương lượng",
        sdt: sdtMua.trim(),
        trangThai: "ChoPhanHoi",
        thoiGian: now,
      };

      if (coSupabase) {
        const { error } = await supabase.from("buy_requests").insert({
          id: yeuCauMoi.id,
          user_id: yeuCauMoi.userId,
          mon_can_mua: yeuCauMoi.monCanMua,
          ngan_sach: yeuCauMoi.nganSach,
          sdt: yeuCauMoi.sdt,
          trang_thai: yeuCauMoi.trangThai,
          thoi_gian: yeuCauMoi.thoiGian,
        });
        if (error) {
          setThongBao("Lỗi lưu dữ liệu: " + error.message);
          return;
        }
      }

      const nextBuy = [yeuCauMoi, ...tatCaDonMua];
      setTatCaDonMua(nextBuy);
      luuLocalFallback(tatCaDonBan, nextBuy);

      setMonCanMua("");
      setNganSach("");
      setThongBao("Đã gửi yêu cầu Cần Mua vào hệ thống. Phản hồi sẽ hiện ở mục bên dưới.");
    }
  };

  const xuLyTuDongDoiIdMoi = () => {
    let idMoi = taoMaIdNgauNhien();
    while (idMoi === userId) {
      idMoi = taoMaIdNgauNhien();
    }
    localStorage.setItem("retrade_user_id", idMoi);
    setUserId(idMoi);
    taiSdtTheoId(idMoi);
    setHienFormId(false);
    setThongBao(`Đã cấp ID mới: ${idMoi}`);
  };

  const xuLyKhoiPhucIdCu = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = nhapIdCu.trim().toUpperCase();
    if (!cleanId) return;
    localStorage.setItem("retrade_user_id", cleanId);
    setUserId(cleanId);
    taiSdtTheoId(cleanId);
    setNhapIdCu("");
    setHienFormId(false);
    setThongBao(`Đã chuyển sang mã ID: ${cleanId}`);
    taiDuLieuChung();
  };

  const copyMaId = () => {
    if (!userId) return;
    navigator.clipboard?.writeText(userId);
    setDaCopyId(true);
    setTimeout(() => setDaCopyId(false), 1800);
  };

  const xuLyBamDongHo = () => {
    if (daXacThucAdmin) {
      setDaXacThucAdmin(false);
      setHienHopMatKhau(false);
      return;
    }
    setHienHopMatKhau((prev) => !prev);
  };

  const xuLyXacThucPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === ADMIN_PIN) {
      setDaXacThucAdmin(true);
      setHienHopMatKhau(false);
      setPinInput("");
      taiDuLieuChung();
    } else {
      alert("Mật khẩu không đúng.");
      setPinInput("");
    }
  };

  const xuLyDuyetGia = async (donId: string) => {
    const giaSo = Number((giaNhapAdmin[donId] || "").replace(/\D/g, ""));
    if (!giaSo) return alert("Vui lòng nhập số tiền thẩm định!");

    if (coSupabase) {
      const { error } = await supabase
        .from("sell_requests")
        .update({ trang_thai: "DaCoGia", gia_tham_dinh: giaSo })
        .eq("id", donId);
      if (error) return alert("Lỗi cập nhật giá: " + error.message);
    }

    const nextSell = tatCaDonBan.map((item) =>
      item.id === donId
        ? { ...item, trangThai: "DaCoGia" as const, giaThamDinh: giaSo }
        : item
    );
    setTatCaDonBan(nextSell);
    luuLocalFallback(nextSell, tatCaDonMua);
    setThongBao(`Đã duyệt giá ${formatTien(giaSo)} cho đơn ${donId}`);
  };

  const xuLyTraLoiMua = async (reqId: string) => {
    const noiDung = (traLoiMuaAdmin[reqId] || "").trim();
    if (!noiDung) return alert("Vui lòng nhập nội dung phản hồi!");

    if (coSupabase) {
      const { error } = await supabase
        .from("buy_requests")
        .update({ trang_thai: "DaTraLoi", admin_tra_loi: noiDung })
        .eq("id", reqId);
      if (error) return alert("Lỗi gửi phản hồi: " + error.message);
    }

    const nextBuy = tatCaDonMua.map((item) =>
      item.id === reqId
        ? { ...item, trangThai: "DaTraLoi" as const, adminTraLoi: noiDung }
        : item
    );
    setTatCaDonMua(nextBuy);
    luuLocalFallback(tatCaDonBan, nextBuy);
    setThongBao(`Đã gửi phản hồi cho yêu cầu ${reqId}`);
  };

  // Bảng tin sản phẩm kiểu chợ đồ cũ (món đã có giá thẩm định + đơn của ID hiện tại nếu lọc)
  const danhSachBangTin = useMemo(() => {
    const daCoGia = tatCaDonBan.filter((d) => d.trangThai === "DaCoGia" && d.giaThamDinh);
    const nguonGoc =
      boLocBangTin === "cua_toi"
        ? tatCaDonBan.filter((d) => d.userId === userId)
        : boLocBangTin === "co_gia"
        ? [...daCoGia, ...MAU_SAN_PHAM_KHO]
        : [...daCoGia, ...tatCaDonBan.filter((d) => d.trangThai !== "DaCoGia"), ...MAU_SAN_PHAM_KHO];

    const uniqueById = Array.from(new Map(nguonGoc.map((item) => [item.id, item])).values());
    const q = tuKhoaLoc.trim().toLowerCase();
    if (!q) return uniqueById;

    return uniqueById.filter(
      (item) =>
        item.tenDo.toLowerCase().includes(q) ||
        item.moTa.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [tatCaDonBan, boLocBangTin, tuKhoaLoc, userId]);

  const donMuaCuaKhach = useMemo(
    () => tatCaDonMua.filter((d) => d.userId === userId),
    [tatCaDonMua, userId]
  );

  const gioPhutGiay = thoiGianThuc
    ? thoiGianThuc.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

  const ngayThangNam = thoiGianThuc
    ? `${thoiGianThuc.getDate().toString().padStart(2, "0")}/${(
        thoiGianThuc.getMonth() + 1
      )
        .toString()
        .padStart(2, "0")}/${thoiGianThuc.getFullYear()}`
    : "--/--/----";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 py-5 px-4">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header + Đồng hồ chạy giây (bấm vào để mở ô mật khẩu) + Quản lý ID */}
        <header className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Bảng Tin Chợ Đồ Cũ Thẩm Định
                </h1>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {coSupabase ? "Đồng bộ Cloud" : "Lưu máy cục bộ"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Định giá trực tiếp • Kiểm tra chất lượng • Phản hồi nhanh gọn
              </p>
            </div>

            {/* Khung đồng hồ thời gian thực */}
            <button
              type="button"
              onClick={xuLyBamDongHo}
              className="text-right bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl border border-slate-700 transition cursor-pointer select-none"
              title="Giờ hiện tại"
            >
              <div className="font-mono text-sm sm:text-base font-bold tracking-wider text-amber-400">
                {gioPhutGiay}
              </div>
              <div className="text-[11px] text-slate-300">{ngayThangNam}</div>
            </button>
          </div>

          {hienHopMatKhau && !daXacThucAdmin && (
            <form
              onSubmit={xuLyXacThucPin}
              className="p-3 rounded-xl bg-slate-900 text-white flex items-center gap-2 border border-slate-700"
            >
              <input
                type="password"
                autoFocus
                placeholder="Nhập mật khẩu..."
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="flex-1 text-sm bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="submit"
                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm px-4 py-2 rounded-lg cursor-pointer"
              >
                Xác nhận
              </button>
              <button
                type="button"
                onClick={() => {
                  setHienHopMatKhau(false);
                  setPinInput("");
                }}
                className="text-xs text-slate-400 hover:text-white px-2 py-2 cursor-pointer"
              >
                Hủy
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 bg-blue-50 border border-blue-200 px-3 py-2 rounded-xl w-full sm:w-auto justify-between sm:justify-start">
              <div className="mr-1">
                <div className="text-[10px] uppercase tracking-wider text-blue-600 font-bold">
                  ID Của Bạn
                </div>
                <div className="font-mono font-bold text-slate-900 text-sm">
                  {userId || "..."}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyMaId}
                  className="text-xs bg-white hover:bg-blue-100 text-blue-700 font-semibold px-2.5 py-1.5 rounded-lg border border-blue-200 transition cursor-pointer"
                >
                  {daCopyId ? "Đã chép" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={xuLyTuDongDoiIdMoi}
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                >
                  Đổi ID
                </button>
                <button
                  type="button"
                  onClick={() => setHienFormId(!hienFormId)}
                  className="text-xs bg-white hover:bg-slate-100 text-slate-700 font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 transition cursor-pointer"
                >
                  {hienFormId ? "Đóng" : "Nhập ID cũ"}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={taiDuLieuChung}
              className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-2 rounded-xl border border-slate-300 transition cursor-pointer"
            >
              {dangTai ? "Đang tải..." : "Làm mới bảng tin"}
            </button>
          </div>

          {hienFormId && (
            <form onSubmit={xuLyKhoiPhucIdCu} className="pt-2 flex gap-2">
              <input
                type="text"
                placeholder="Nhập mã ID cũ để khôi phục dữ liệu (VD: KH-4821B)..."
                value={nhapIdCu}
                onChange={(e) => setNhapIdCu(e.target.value)}
                className="flex-1 text-sm border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold px-4 py-2 rounded-xl cursor-pointer"
              >
                Khôi phục
              </button>
            </form>
          )}
        </header>

        {/* Kho Data Tổng Hợp chỉ mở khi bấm đồng hồ + nhập đúng mật khẩu */}
        {daXacThucAdmin && (
          <section className="bg-slate-900 text-slate-100 rounded-2xl p-5 shadow-md border border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Kho Data Tổng Hợp Nội Bộ
                </div>
                <div className="text-xs text-slate-400">
                  {tatCaDonBan.length} đơn bán • {tatCaDonMua.length} yêu cầu mua
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdminTab("ban")}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    adminTab === "ban"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  Cần Bán ({tatCaDonBan.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab("mua")}
                  className={`text-xs px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    adminTab === "mua"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  Cần Mua ({tatCaDonMua.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDaXacThucAdmin(false)}
                  className="text-xs bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  Khóa
                </button>
              </div>
            </div>

            {adminTab === "ban" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tatCaDonBan.length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">Chưa có đơn Cần Bán nào.</div>
                ) : (
                  tatCaDonBan.map((don) => (
                    <div
                      key={don.id}
                      className="p-3.5 rounded-xl bg-slate-800 border border-slate-700 space-y-2"
                    >
                      <div className="flex justify-between items-start gap-2 text-xs">
                        <div>
                          <span className="bg-amber-500/20 text-amber-300 font-mono px-1.5 py-0.5 rounded">
                            {don.userId}
                          </span>{" "}
                          <span className="font-bold text-white">{don.tenDo}</span>
                          <div className="text-slate-400 mt-0.5">{don.moTa}</div>
                          <div className="text-slate-300 mt-0.5">
                            SĐT/Zalo:{" "}
                            <a
                              href={`https://zalo.me/${don.sdt}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-amber-400 underline"
                            >
                              {don.sdt}
                            </a>
                          </div>
                        </div>
                        <span className="text-slate-400 shrink-0">{don.thoiGian}</span>
                      </div>

                      {don.anhPreviews.length > 0 && (
                        <div className="flex gap-2">
                          {don.anhPreviews.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt="Ảnh khách gửi"
                              className="w-12 h-12 object-cover rounded-lg border border-slate-600"
                            />
                          ))}
                        </div>
                      )}

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          placeholder={
                            don.giaThamDinh
                              ? `Giá hiện tại: ${formatTien(don.giaThamDinh)}`
                              : "Nhập giá thẩm định (VNĐ)..."
                          }
                          value={giaNhapAdmin[don.id] || ""}
                          onChange={(e) =>
                            setGiaNhapAdmin({
                              ...giaNhapAdmin,
                              [don.id]: e.target.value,
                            })
                          }
                          className="flex-1 text-xs bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => xuLyDuyetGia(don.id)}
                          className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs px-3 py-2 rounded-lg cursor-pointer"
                        >
                          Duyệt giá
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tatCaDonMua.length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">Chưa có yêu cầu Cần Mua nào.</div>
                ) : (
                  tatCaDonMua.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-slate-800 border border-slate-700 space-y-2"
                    >
                      <div className="flex justify-between items-start gap-2 text-xs">
                        <div>
                          <span className="bg-blue-500/20 text-blue-300 font-mono px-1.5 py-0.5 rounded">
                            {req.userId}
                          </span>{" "}
                          <span className="font-bold text-white">{req.monCanMua}</span>
                          <div className="text-slate-400 mt-0.5">
                            Ngân sách: {req.nganSach}
                          </div>
                          <div className="text-slate-300 mt-0.5">
                            SĐT/Zalo:{" "}
                            <a
                              href={`https://zalo.me/${req.sdt}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-400 underline"
                            >
                              {req.sdt}
                            </a>
                          </div>
                        </div>
                        <span className="text-slate-400 shrink-0">{req.thoiGian}</span>
                      </div>

                      {req.adminTraLoi && (
                        <div className="text-xs text-emerald-400">
                          Đã trả lời: {req.adminTraLoi}
                        </div>
                      )}

                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Nhập phản hồi báo hàng..."
                          value={traLoiMuaAdmin[req.id] || ""}
                          onChange={(e) =>
                            setTraLoiMuaAdmin({
                              ...traLoiMuaAdmin,
                              [req.id]: e.target.value,
                            })
                          }
                          className="flex-1 text-xs bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => xuLyTraLoiMua(req.id)}
                          className="bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs px-3 py-2 rounded-lg cursor-pointer"
                        >
                          Trả lời
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}

        {thongBao && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
            {thongBao}
          </div>
        )}

        {/* Layout chính: Bảng tin sản phẩm bên trái (8 cột) + Box CẦN BÁN / CẦN MUA cố định bên phải (4 cột) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CỘT TRÁI: Bảng tin sản phẩm kiểu chợ đồ cũ */}
          <main className="lg:col-span-8 space-y-4">
            <section className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  placeholder="Tìm món đồ cũ, tên sản phẩm, mã tin..."
                  value={tuKhoaLoc}
                  onChange={(e) => setTuKhoaLoc(e.target.value)}
                  className="flex-1 text-sm border border-slate-300 rounded-xl px-3.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBoLocBangTin("tat_ca")}
                    className={`text-xs px-3 py-2 rounded-xl font-semibold cursor-pointer border ${
                      boLocBangTin === "tat_ca"
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoLocBangTin("co_gia")}
                    className={`text-xs px-3 py-2 rounded-xl font-semibold cursor-pointer border ${
                      boLocBangTin === "co_gia"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Đã định giá
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoLocBangTin("cua_toi")}
                    className={`text-xs px-3 py-2 rounded-xl font-semibold cursor-pointer border ${
                      boLocBangTin === "cua_toi"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Tin của {userId || "tôi"}
                  </button>
                </div>
              </div>

              {danhSachBangTin.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Không tìm thấy sản phẩm phù hợp.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  {danhSachBangTin.map((item) => {
                    const coAnh = item.anhPreviews.length > 0;
                    const daDuyet = item.trangThai === "DaCoGia" && Boolean(item.giaThamDinh);

                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between hover:border-amber-400 transition"
                      >
                        <div>
                          <div className="h-40 bg-slate-100 relative overflow-hidden">
                            {coAnh ? (
                              <img
                                src={item.anhPreviews[0]}
                                alt={item.tenDo}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs px-4 text-center">
                                <span className="font-mono text-[11px] bg-white px-2.5 py-1 rounded-md border border-slate-200 text-slate-600">
                                  {item.id}
                                </span>
                                <span className="mt-1.5">Hàng kiểm định chất lượng</span>
                              </div>
                            )}

                            <span
                              className={`absolute top-2.5 left-2.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                daDuyet
                                  ? "bg-emerald-600 text-white"
                                  : "bg-amber-500 text-white"
                              }`}
                            >
                              {daDuyet ? "Đã thẩm định giá" : "Chờ duyệt giá"}
                            </span>
                          </div>

                          <div className="p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span className="font-mono">{item.id}</span>
                              <span>{item.thoiGian}</span>
                            </div>

                            <h2 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-2">
                              {item.tenDo}
                            </h2>

                            <p className="text-xs text-slate-600 line-clamp-2">
                              {item.moTa}
                            </p>
                          </div>
                        </div>

                        <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div
                            className={`font-bold text-sm ${
                              daDuyet ? "text-rose-600" : "text-amber-700 text-xs"
                            }`}
                          >
                            {formatTien(item.giaThamDinh)}
                          </div>

                          {daDuyet ? (
                            <a
                              href={taoLinkZalo(
                                `Chào bạn, tôi [${userId}] quan tâm sản phẩm "${item.tenDo}" (${item.id}) giá ${formatTien(
                                  item.giaThamDinh
                                )}.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg transition shrink-0"
                            >
                              Liên hệ chốt
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400">Đang định giá</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Phản hồi các yêu cầu CẦN MUA của ID hiện tại */}
            {donMuaCuaKhach.length > 0 && (
              <section className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-3">
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Yêu cầu CẦN MUA của mã {userId}
                </h3>
                <div className="space-y-2.5">
                  {donMuaCuaKhach.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md font-semibold">
                            {req.id}
                          </span>
                          <div className="font-bold text-slate-900 text-sm mt-1">
                            {req.monCanMua}
                          </div>
                          <div className="text-xs text-slate-500">
                            Ngân sách: {req.nganSach}
                          </div>
                        </div>
                        <span className="text-xs text-slate-400">{req.thoiGian}</span>
                      </div>

                      {req.trangThai === "DaTraLoi" && req.adminTraLoi ? (
                        <div className="p-2.5 rounded-lg bg-white border border-blue-200 text-xs space-y-1">
                          <div className="font-bold text-blue-700">Phản hồi từ hệ thống:</div>
                          <div className="text-slate-800">{req.adminTraLoi}</div>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-blue-700">
                          Trạng thái: Đang kiểm tra hàng & phản hồi...
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>

          {/* CỘT PHẢI: Box cố định (luôn bám khi cuộn trang) gồm 2 nút CẦN BÁN & CẦN MUA */}
          <aside className="lg:col-span-4 lg:sticky lg:top-5 space-y-4">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTab("ban");
                    setThongBao("");
                  }}
                  className={`p-3.5 rounded-xl font-bold text-left transition cursor-pointer border ${
                    tab === "ban"
                      ? "bg-amber-500 text-white border-amber-600 shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50"
                  }`}
                >
                  <div className="text-sm sm:text-base">CẦN BÁN</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      tab === "ban" ? "text-amber-100" : "text-slate-500"
                    }`}
                  >
                    Gửi ảnh định giá
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab("mua");
                    setThongBao("");
                  }}
                  className={`p-3.5 rounded-xl font-bold text-left transition cursor-pointer border ${
                    tab === "mua"
                      ? "bg-blue-600 text-white border-blue-700 shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50"
                  }`}
                >
                  <div className="text-sm sm:text-base">CẦN MUA</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      tab === "mua" ? "text-blue-100" : "text-slate-500"
                    }`}
                  >
                    Gửi nhu cầu mua
                  </div>
                </button>
              </div>

              <form onSubmit={xuLyGui} className="space-y-3">
                {tab === "ban" ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tên món đồ cần bán *
                      </label>
                      <input
                        type="text"
                        placeholder="VD: Laptop, Điện thoại, Tai nghe..."
                        value={tenDo}
                        onChange={(e) => setTenDo(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mô tả tình trạng
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Tình trạng máy, pin, lỗi (nếu có)..."
                        value={moTa}
                        onChange={(e) => setMoTa(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ảnh thực tế (tối đa 4 ảnh)
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={xuLyChonAnh}
                        className="block w-full text-xs text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100 cursor-pointer"
                      />

                      {anhPreviews.length > 0 && (
                        <div className="grid grid-cols-4 gap-1.5 mt-2">
                          {anhPreviews.map((src, idx) => (
                            <div key={idx} className="relative">
                              <img
                                src={src}
                                alt={`Ảnh ${idx + 1}`}
                                className="w-full h-14 object-cover rounded-lg border border-slate-200"
                              />
                              <button
                                type="button"
                                onClick={() => xoaAnhPreview(idx)}
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Số điện thoại / Zalo *
                      </label>
                      <input
                        type="tel"
                        placeholder="Nhập SĐT / Zalo nhận báo giá"
                        value={sdtBan}
                        onChange={(e) => setSdtBan(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 rounded-xl text-sm transition cursor-pointer"
                    >
                      Gửi ảnh chờ thẩm định giá
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Món đồ bạn cần tìm mua *
                      </label>
                      <input
                        type="text"
                        placeholder="VD: SSD NVMe, Laptop cũ, Màn hình..."
                        value={monCanMua}
                        onChange={(e) => setMonCanMua(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ngân sách dự kiến
                      </label>
                      <input
                        type="text"
                        placeholder="VD: Khoảng 3 triệu hoặc thương lượng"
                        value={nganSach}
                        onChange={(e) => setNganSach(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Số điện thoại / Zalo *
                      </label>
                      <input
                        type="tel"
                        placeholder="Nhập SĐT / Zalo để nhận báo hàng"
                        value={sdtMua}
                        onChange={(e) => setSdtMua(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl text-sm transition cursor-pointer"
                    >
                      Gửi yêu cầu tìm mua
                    </button>
                  </>
                )}
              </form>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}