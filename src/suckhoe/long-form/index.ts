import baNgayTruocDamCuoi from "./ba-ngay-truoc-dam-cuoi.json";
import threeDaysBeforeTheWedding from "./3-days-before-the-wedding.json";
import loiNguyenGiengCuTap01 from "./loi-nguyen-gieng-cu-tap-01.json";
import loiNguyenGiengCuTap02 from "./loi-nguyen-gieng-cu-tap-02.json";
import loiNguyenGiengCuTap03 from "./loi-nguyen-gieng-cu-tap-03.json";
import loiNguyenGiengCuTap04 from "./loi-nguyen-gieng-cu-tap-04.json";
import loiNguyenGiengCuTap05 from "./loi-nguyen-gieng-cu-tap-05.json";
import dungTraLoiTap01 from "./dung-tra-loi-tap-01.json";
import dungTraLoiTap02 from "./dung-tra-loi-tap-02.json";
import dungTraLoiTap03 from "./dung-tra-loi-tap-03.json";
import dungTraLoiTap04 from "./dung-tra-loi-tap-04.json";
import dungTraLoiTap05 from "./dung-tra-loi-tap-05.json";
import huMaGaTap01 from "./hu-ma-ga-tap-01.json";
import huMaGaTap02 from "./hu-ma-ga-tap-02.json";
import huMaGaTap03 from "./hu-ma-ga-tap-03.json";
import huMaGaTap04 from "./hu-ma-ga-tap-04.json";
import huMaGaTap05 from "./hu-ma-ga-tap-05.json";
import demKhamLiemTap01 from "./dem-kham-liem-tap-01.json";
import demKhamLiemTap02 from "./dem-kham-liem-tap-02.json";
import demKhamLiemTap03 from "./dem-kham-liem-tap-03.json";
import demKhamLiemTap04 from "./dem-kham-liem-tap-04.json";
import demKhamLiemTap05 from "./dem-kham-liem-tap-05.json";
import chuyenDoDemTap01 from "./chuyen-do-dem-tap-01.json";
import chuyenDoDemTap02 from "./chuyen-do-dem-tap-02.json";
import chuyenDoDemTap03 from "./chuyen-do-dem-tap-03.json";
import chuyenDoDemTap04 from "./chuyen-do-dem-tap-04.json";
import chuyenDoDemTap05 from "./chuyen-do-dem-tap-05.json";
import honMaTap01 from "./hon-ma-tap-01.json";
import honMaTap02 from "./hon-ma-tap-02.json";
import honMaTap03 from "./hon-ma-tap-03.json";
import honMaTap04 from "./hon-ma-tap-04.json";
import honMaTap05 from "./hon-ma-tap-05.json";
import quanTaiTroiTap01 from "./quan-tai-troi-tap-01.json";
import quanTaiTroiTap02 from "./quan-tai-troi-tap-02.json";
import quanTaiTroiTap03 from "./quan-tai-troi-tap-03.json";
import quanTaiTroiTap04 from "./quan-tai-troi-tap-04.json";
import quanTaiTroiTap05 from "./quan-tai-troi-tap-05.json";
import mieuHoangTap01 from "./mieu-hoang-tap-01.json";
import mieuHoangTap02 from "./mieu-hoang-tap-02.json";
import mieuHoangTap03 from "./mieu-hoang-tap-03.json";
import mieuHoangTap04 from "./mieu-hoang-tap-04.json";
import mieuHoangTap05 from "./mieu-hoang-tap-05.json";
import cayDaTap01 from "./cay-da-tap-01.json";
import cayDaTap02 from "./cay-da-tap-02.json";
import cayDaTap03 from "./cay-da-tap-03.json";
import cayDaTap04 from "./cay-da-tap-04.json";
import cayDaTap05 from "./cay-da-tap-05.json";
import cauKhiTap01 from "./cau-khi-tap-01.json";
import cauKhiTap02 from "./cau-khi-tap-02.json";
import cauKhiTap03 from "./cau-khi-tap-03.json";
import cauKhiTap04 from "./cau-khi-tap-04.json";
import cauKhiTap05 from "./cau-khi-tap-05.json";
import nguoiDiDanMuaTap01 from "./nguoi-di-dan-mua-tap-01.json";
import nguoiDiDanMuaTap02 from "./nguoi-di-dan-mua-tap-02.json";
import nguoiDiDanMuaTap03 from "./nguoi-di-dan-mua-tap-03.json";
import nguoiDiDanMuaTap04 from "./nguoi-di-dan-mua-tap-04.json";
import nguoiDiDanMuaTap05 from "./nguoi-di-dan-mua-tap-05.json";
import denDauXanhTap01 from "./den-dau-xanh-tap-01.json";
import denDauXanhTap02 from "./den-dau-xanh-tap-02.json";
import denDauXanhTap03 from "./den-dau-xanh-tap-03.json";
import denDauXanhTap04 from "./den-dau-xanh-tap-04.json";
import denDauXanhTap05 from "./den-dau-xanh-tap-05.json";
import chiecKhanTrangTap01 from "./chiec-khan-trang-tap-01.json";
import chiecKhanTrangTap02 from "./chiec-khan-trang-tap-02.json";
import chiecKhanTrangTap03 from "./chiec-khan-trang-tap-03.json";
import chiecKhanTrangTap04 from "./chiec-khan-trang-tap-04.json";
import chiecKhanTrangTap05 from "./chiec-khan-trang-tap-05.json";
import ngoMoCoTap01 from "./ngo-mo-co-tap-01.json";
import ngoMoCoTap02 from "./ngo-mo-co-tap-02.json";
import ngoMoCoTap03 from "./ngo-mo-co-tap-03.json";
import ngoMoCoTap04 from "./ngo-mo-co-tap-04.json";
import ngoMoCoTap05 from "./ngo-mo-co-tap-05.json";
import { LongFormEpisode } from "./types";

// Long-form (~20-60 min, landscape) Suc Khoe episodes — a separate format
// from the Shorts pipeline, one continuous story per episode instead of
// independent scenes. Add a new one: create `long-form/<slug>.json` with
// the same shape, import it here, add it to this list.
import ChuongChuaTap01 from "./chuong-chua-tap-01.json";
import ChuongChuaTap02 from "./chuong-chua-tap-02.json";
import ChuongChuaTap03 from "./chuong-chua-tap-03.json";
import ChuongChuaTap04 from "./chuong-chua-tap-04.json";
import ChuongChuaTap05 from "./chuong-chua-tap-05.json";
import GheMuaLuTap01 from "./ghe-mua-lu-tap-01.json";
import GheMuaLuTap02 from "./ghe-mua-lu-tap-02.json";
import GheMuaLuTap03 from "./ghe-mua-lu-tap-03.json";
import GheMuaLuTap04 from "./ghe-mua-lu-tap-04.json";
import GheMuaLuTap05 from "./ghe-mua-lu-tap-05.json";
import OngThoDucTap01 from "./ong-tho-duc-tap-01.json";
import OngThoDucTap02 from "./ong-tho-duc-tap-02.json";
import OngThoDucTap03 from "./ong-tho-duc-tap-03.json";
import OngThoDucTap04 from "./ong-tho-duc-tap-04.json";
import OngThoDucTap05 from "./ong-tho-duc-tap-05.json";
import BucVaiDoTap01 from "./buc-vai-do-tap-01.json";
import BucVaiDoTap02 from "./buc-vai-do-tap-02.json";
import BucVaiDoTap03 from "./buc-vai-do-tap-03.json";
import BucVaiDoTap04 from "./buc-vai-do-tap-04.json";
import BucVaiDoTap05 from "./buc-vai-do-tap-05.json";
import CanNhaRongTap01 from "./can-nha-rong-tap-01.json";
import CanNhaRongTap02 from "./can-nha-rong-tap-02.json";
import CanNhaRongTap03 from "./can-nha-rong-tap-03.json";
import CanNhaRongTap04 from "./can-nha-rong-tap-04.json";
import CanNhaRongTap05 from "./can-nha-rong-tap-05.json";
import DanOcDenTap01 from "./dan-oc-den-tap-01.json";
import DanOcDenTap02 from "./dan-oc-den-tap-02.json";
import DanOcDenTap03 from "./dan-oc-den-tap-03.json";
import DanOcDenTap04 from "./dan-oc-den-tap-04.json";
import DanOcDenTap05 from "./dan-oc-den-tap-05.json";
import HomGoSoTap01 from "./hom-go-so-tap-01.json";
import HomGoSoTap02 from "./hom-go-so-tap-02.json";
import HomGoSoTap03 from "./hom-go-so-tap-03.json";
import HomGoSoTap04 from "./hom-go-so-tap-04.json";
import HomGoSoTap05 from "./hom-go-so-tap-05.json";
import XacSongTap01 from "./xac-song-tap-01.json";
import XacSongTap02 from "./xac-song-tap-02.json";
import XacSongTap03 from "./xac-song-tap-03.json";
import XacSongTap04 from "./xac-song-tap-04.json";
import XacSongTap05 from "./xac-song-tap-05.json";
import TiengKhanPhatTap01 from "./tieng-khan-phat-tap-01.json";
import TiengKhanPhatTap02 from "./tieng-khan-phat-tap-02.json";
import TiengKhanPhatTap03 from "./tieng-khan-phat-tap-03.json";
import TiengKhanPhatTap04 from "./tieng-khan-phat-tap-04.json";
import TiengKhanPhatTap05 from "./tieng-khan-phat-tap-05.json";
import DamCuoiDoTap01 from "./dam-cuoi-do-tap-01.json";
import DamCuoiDoTap02 from "./dam-cuoi-do-tap-02.json";
import DamCuoiDoTap03 from "./dam-cuoi-do-tap-03.json";
import DamCuoiDoTap04 from "./dam-cuoi-do-tap-04.json";
import DamCuoiDoTap05 from "./dam-cuoi-do-tap-05.json";
import AoSenTap01 from "./ao-sen-tap-01.json";
import AoSenTap02 from "./ao-sen-tap-02.json";
import AoSenTap03 from "./ao-sen-tap-03.json";
import AoSenTap04 from "./ao-sen-tap-04.json";
import AoSenTap05 from "./ao-sen-tap-05.json";
import BenDoCuTap01 from "./ben-do-cu-tap-01.json";
import BenDoCuTap02 from "./ben-do-cu-tap-02.json";
import BenDoCuTap03 from "./ben-do-cu-tap-03.json";
import BenDoCuTap04 from "./ben-do-cu-tap-04.json";
import BenDoCuTap05 from "./ben-do-cu-tap-05.json";
import CaiGuongThoTap01 from "./cai-guong-tho-tap-01.json";
import CaiGuongThoTap02 from "./cai-guong-tho-tap-02.json";
import CaiGuongThoTap03 from "./cai-guong-tho-tap-03.json";
import CaiGuongThoTap04 from "./cai-guong-tho-tap-04.json";
import CaiGuongThoTap05 from "./cai-guong-tho-tap-05.json";
import ThapTramNamTap01 from "./thap-tram-nam-tap-01.json";
import ThapTramNamTap02 from "./thap-tram-nam-tap-02.json";
import ThapTramNamTap03 from "./thap-tram-nam-tap-03.json";
import ThapTramNamTap04 from "./thap-tram-nam-tap-04.json";
import ThapTramNamTap05 from "./thap-tram-nam-tap-05.json";
import KhucSongTrangTap01 from "./khuc-song-trang-tap-01.json";
import KhucSongTrangTap02 from "./khuc-song-trang-tap-02.json";
import KhucSongTrangTap03 from "./khuc-song-trang-tap-03.json";
import KhucSongTrangTap04 from "./khuc-song-trang-tap-04.json";
import KhucSongTrangTap05 from "./khuc-song-trang-tap-05.json";
import OngDatCopTap01 from "./ong-dat-cop-tap-01.json";
import OngDatCopTap02 from "./ong-dat-cop-tap-02.json";
import OngDatCopTap03 from "./ong-dat-cop-tap-03.json";
import OngDatCopTap04 from "./ong-dat-cop-tap-04.json";
import OngDatCopTap05 from "./ong-dat-cop-tap-05.json";
import BanTayInTap01 from "./ban-tay-in-tap-01.json";
import BanTayInTap02 from "./ban-tay-in-tap-02.json";
import BanTayInTap03 from "./ban-tay-in-tap-03.json";
import BanTayInTap04 from "./ban-tay-in-tap-04.json";
import BanTayInTap05 from "./ban-tay-in-tap-05.json";
import XomBoHoangTap01 from "./xom-bo-hoang-tap-01.json";
import XomBoHoangTap02 from "./xom-bo-hoang-tap-02.json";
import XomBoHoangTap03 from "./xom-bo-hoang-tap-03.json";
import XomBoHoangTap04 from "./xom-bo-hoang-tap-04.json";
import XomBoHoangTap05 from "./xom-bo-hoang-tap-05.json";
import CaiChuSauTap01 from "./cai-chu-sau-tap-01.json";
import CaiChuSauTap02 from "./cai-chu-sau-tap-02.json";
import CaiChuSauTap03 from "./cai-chu-sau-tap-03.json";
import CaiChuSauTap04 from "./cai-chu-sau-tap-04.json";
import CaiChuSauTap05 from "./cai-chu-sau-tap-05.json";
import DenLongDoTap01 from "./den-long-do-tap-01.json";
import DenLongDoTap02 from "./den-long-do-tap-02.json";
import DenLongDoTap03 from "./den-long-do-tap-03.json";
import DenLongDoTap04 from "./den-long-do-tap-04.json";
import DenLongDoTap05 from "./den-long-do-tap-05.json";
import CaiAoMoCoTap01 from "./cai-ao-mo-co-tap-01.json";
import CaiAoMoCoTap02 from "./cai-ao-mo-co-tap-02.json";
import CaiAoMoCoTap03 from "./cai-ao-mo-co-tap-03.json";
import CaiAoMoCoTap04 from "./cai-ao-mo-co-tap-04.json";
import CaiAoMoCoTap05 from "./cai-ao-mo-co-tap-05.json";
import NgoiAmTrenNuiTap01 from "./ngoi-am-tren-nui-tap-01.json";
import NgoiAmTrenNuiTap02 from "./ngoi-am-tren-nui-tap-02.json";
import NgoiAmTrenNuiTap03 from "./ngoi-am-tren-nui-tap-03.json";
import NgoiAmTrenNuiTap04 from "./ngoi-am-tren-nui-tap-04.json";
import NgoiAmTrenNuiTap05 from "./ngoi-am-tren-nui-tap-05.json";
export const LONG_FORM_EPISODES: LongFormEpisode[] = [
  baNgayTruocDamCuoi,
  threeDaysBeforeTheWedding,
  // Horror arc (CR-002): "Loi nguyen gieng cu" - one continuous ghost
  // story in 5 ~30-min episodes, shared sceneImages across episodes.
  loiNguyenGiengCuTap01,
  loiNguyenGiengCuTap02,
  loiNguyenGiengCuTap03,
  loiNguyenGiengCuTap04,
  loiNguyenGiengCuTap05,
  // Horror arc 2 (owner direction 2026-10-10: drop xianxia, focus on
  // gripping ghost stories): "Dung tra loi" - a voice-mimicking spirit
  // arc in 5 ~25-min episodes, shares the village-ghost tone of Gieng Cu
  // but a different mechanism (answering = opening the door for it).
  dungTraLoiTap01,
  dungTraLoiTap02,
  dungTraLoiTap03,
  dungTraLoiTap04,
  dungTraLoiTap05,
  // Horror arc 3 (PO topic ranking, docs/PO-001): "Hu ma ga" - a Tay
  // highland family bound to a spirit jar (ma ga). Twist at tap 4: the
  // bound spirit is the murdered soul-seller - the arc turns from
  // haunting into a debt-and-atonement story.
  huMaGaTap01,
  huMaGaTap02,
  huMaGaTap03,
  huMaGaTap04,
  huMaGaTap05,
  // Horror arc 4 (PO topic rank #3, docs/PO-001): "Dem kham liem" - a
  // funeral-night corpse possession (tu thi troi day). Twist at tap 4:
  // the grandfather who kept the spirit-jar for luck turns out to be
  // the banished lover of the drowned girl inside it - the arc turns
  // from haunting into a 70-year star-crossed love story.
  demKhamLiemTap01,
  demKhamLiemTap02,
  demKhamLiemTap03,
  demKhamLiemTap04,
  demKhamLiemTap05,
  // Horror arc 5: "Chuyen do dem" - a night-ferryman arc. Son takes
  // over father's night ferry after he vanishes mid-river; the
  // passengers are the dead a village sank 40 years ago. Twist at
  // tap 4: the father went under voluntarily to become the return
  // ferryman so the son can survive the final one-way crossing.
  chuyenDoDemTap01,
  chuyenDoDemTap02,
  chuyenDoDemTap03,
  chuyenDoDemTap04,
  chuyenDoDemTap05,
  // Horror arc 6: "Hon ma" - a mountain-village ghost wedding. A
  // photographer is lured up the pass as the substitute groom; twist
  // at tap 3-4: the bride is not the monster, the village witch who
  // sealed her for 60 years is - the arc turns from haunting into a
  // rescue of two lovers separated for sixty years.
  honMaTap01,
  honMaTap02,
  honMaTap03,
  honMaTap04,
  honMaTap05,
  // Horror arc 7: "Quan tai troi" - a drifting black coffin returns to
  // a flooded village, carved with the mark of the local carpenter's
  // own craft, seeking the unpaid debt of a 40-year-old desecration.
  quanTaiTroiTap01,
  quanTaiTroiTap02,
  quanTaiTroiTap03,
  quanTaiTroiTap04,
  quanTaiTroiTap05,
  mieuHoangTap01,
  mieuHoangTap02,
  mieuHoangTap03,
  mieuHoangTap04,
  mieuHoangTap05,
  cayDaTap01,
  cayDaTap02,
  cayDaTap03,
  cayDaTap04,
  cayDaTap05,
  cauKhiTap01,
  cauKhiTap02,
  cauKhiTap03,
  cauKhiTap04,
  cauKhiTap05,
  // Horror arc 8 (backlog C: nguoi-di-dan-mua): "Nguoi di danh mua" - a
  // rain-night soul-retriever who nets the vong of the drowned and jars
  // them under his stilt house until kin call them home by name. Twist
  // at tap 4-5: the nameless jar older than his own trade tries to trade
  // itself for the protagonist's brother; it is finally freed when the
  // village gives it back the name it forgot - the unmourned ferryman
  // who was the whirlpool's first soul.
  nguoiDiDanMuaTap01,
  nguoiDiDanMuaTap02,
  nguoiDiDanMuaTap03,
  nguoiDiDanMuaTap04,
  nguoiDiDanMuaTap05,
  // Horror arc 9 (backlog C: den-dau-xanh): "Bong den dau xanh" - a
  // marsh ghost-light that turns out to be a lamplighter banished for a
  // granary fire he did not set, still guarding the night crossing.
  // Twist at tap 3: the protagonist's own grandfather was the false
  // witness; tap 4 unearths the lamplighter's letter forgiving him -
  // the arc turns from haunting into debt-and-atonement.
  denDauXanhTap01,
  denDauXanhTap02,
  denDauXanhTap03,
  denDauXanhTap04,
  denDauXanhTap05,
  // Horror arc 10 (backlog C: chiec-khan-trang): "Chiec khan trang" -
  // a white cloth that keeps reappearing on the main roof beam is not a
  // death omen but a midwife's lifelong signal to gather family before
  // a passing. Twist at tap 3: the cloth calls the living home, it does
  // not mark the dying - the arc turns from omen-fear into gratitude.
  chiecKhanTrangTap01,
  chiecKhanTrangTap02,
  chiecKhanTrangTap03,
  chiecKhanTrangTap04,
  chiecKhanTrangTap05,
  // Horror arc 11 (motif pool: ngo-mo-co): "Ngoi mo co" - an unmarked
  // grave in an abandoned hillside cemetery whose soil never dries, and
  // the woman combing her hair on it every full moon. Twist at tap 3-4:
  // the stonemason's own grandfather took a gold coin to carve her stele
  // sixty years ago and never did - and the name the whole village
  // remembers is not the name she can be called home by.
  ngoMoCoTap01,
  ngoMoCoTap02,
  ngoMoCoTap03,
  ngoMoCoTap04,
  ngoMoCoTap05,
  ChuongChuaTap01,
  ChuongChuaTap02,
  ChuongChuaTap03,
  ChuongChuaTap04,
  ChuongChuaTap05,
  GheMuaLuTap01,
  GheMuaLuTap02,
  GheMuaLuTap03,
  GheMuaLuTap04,
  GheMuaLuTap05,
  OngThoDucTap01,
  OngThoDucTap02,
  OngThoDucTap03,
  OngThoDucTap04,
  OngThoDucTap05,
  BucVaiDoTap01,
  BucVaiDoTap02,
  BucVaiDoTap03,
  BucVaiDoTap04,
  BucVaiDoTap05,
  CanNhaRongTap01,
  CanNhaRongTap02,
  CanNhaRongTap03,
  CanNhaRongTap04,
  CanNhaRongTap05,
  DanOcDenTap01,
  DanOcDenTap02,
  DanOcDenTap03,
  DanOcDenTap04,
  DanOcDenTap05,
  HomGoSoTap01,
  HomGoSoTap02,
  HomGoSoTap03,
  HomGoSoTap04,
  HomGoSoTap05,
  XacSongTap01,
  XacSongTap02,
  XacSongTap03,
  XacSongTap04,
  XacSongTap05,
  TiengKhanPhatTap01,
  TiengKhanPhatTap02,
  TiengKhanPhatTap03,
  TiengKhanPhatTap04,
  TiengKhanPhatTap05,
  DamCuoiDoTap01,
  DamCuoiDoTap02,
  DamCuoiDoTap03,
  DamCuoiDoTap04,
  DamCuoiDoTap05,
  AoSenTap01,
  AoSenTap02,
  AoSenTap03,
  AoSenTap04,
  AoSenTap05,
  BenDoCuTap01,
  BenDoCuTap02,
  BenDoCuTap03,
  BenDoCuTap04,
  BenDoCuTap05,
  CaiGuongThoTap01,
  CaiGuongThoTap02,
  CaiGuongThoTap03,
  CaiGuongThoTap04,
  CaiGuongThoTap05,
  ThapTramNamTap01,
  ThapTramNamTap02,
  ThapTramNamTap03,
  ThapTramNamTap04,
  ThapTramNamTap05,
  KhucSongTrangTap01,
  KhucSongTrangTap02,
  KhucSongTrangTap03,
  KhucSongTrangTap04,
  KhucSongTrangTap05,
  OngDatCopTap01,
  OngDatCopTap02,
  OngDatCopTap03,
  OngDatCopTap04,
  OngDatCopTap05,
  BanTayInTap01,
  BanTayInTap02,
  BanTayInTap03,
  BanTayInTap04,
  BanTayInTap05,
  XomBoHoangTap01,
  XomBoHoangTap02,
  XomBoHoangTap03,
  XomBoHoangTap04,
  XomBoHoangTap05,
  CaiChuSauTap01,
  CaiChuSauTap02,
  CaiChuSauTap03,
  CaiChuSauTap04,
  CaiChuSauTap05,
  DenLongDoTap01,
  DenLongDoTap02,
  DenLongDoTap03,
  DenLongDoTap04,
  DenLongDoTap05,
  CaiAoMoCoTap01,
  CaiAoMoCoTap02,
  CaiAoMoCoTap03,
  CaiAoMoCoTap04,
  CaiAoMoCoTap05,
  NgoiAmTrenNuiTap01,
  NgoiAmTrenNuiTap02,
  NgoiAmTrenNuiTap03,
  NgoiAmTrenNuiTap04,
  NgoiAmTrenNuiTap05,
] as LongFormEpisode[];
