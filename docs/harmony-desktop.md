# linpo 鸿蒙电脑桌面客户端

鸿蒙电脑不能安装现在的 Mac / Windows / Linux 桌面安装包。这个目录把现有 Electron 桌面端装进华为的鸿蒙 Electron 壳，窗口里仍然打开同一套网页工作台。

第一版只连接已经部署好的服务器。它不会在这台鸿蒙电脑上启动 Docker，也不会让机器人操作这台电脑，也不会走桌面版的自动更新。

## 需要准备

- 一台 HarmonyOS 6 或 7 的鸿蒙电脑，CPU 为 ARM64
- DevEco Studio 6 或更新版本
- 华为账号，用来给 HAP 签名
- 华为发布的 **Electron 40** 鸿蒙编译产物（`electron40-release`），解压后能看到 `ohos_hap`
- 已经能打开的工作台服务器地址

模拟器目前跑不了这套 Electron，必须用真机。

不要把华为的 `libelectron.so` 等运行库提交进这个仓库。它们只留在你自己的构建目录里。

## 打包

在仓库根目录：

```bash
pnpm --filter @rakazo/desktop-harmony pack:app
```

这会编译现有桌面端，并写出 `apps/desktop-harmony/out/app`。入口是 `bootstrap.mjs`，它会关掉硬件加速，并标记当前是鸿蒙桌面端。

然后把华为的 `ohos_hap` 路径告诉组装脚本：

```bash
HARMONY_OHOS_HAP=/path/to/electron-release/ohos_hap \
  pnpm --filter @rakazo/desktop-harmony assemble
```

组装结果在 `apps/desktop-harmony/out/ohos_hap`。用 DevEco Studio 打开这个目录，配置签名，连接鸿蒙电脑后运行。

命令行安装已签名 HAP：

```bash
hdc install -r apps/desktop-harmony/out/ohos_hap/electron/build/default/outputs/default/electron-default-signed.hap
```

## 第一次打开

1. 选择已有服务器，或填写工作台地址。
2. 公网地址必须是 HTTPS。
3. 登录后即可聊天、查看机器人的电脑、改设置。
4. 第一次用麦克风时，系统会询问是否允许。文件选择走系统自带的选择窗口。

“在这台电脑上运行”不会出现。自动更新不可用，升级时重新安装新的 HAP。

## 本环境能测什么

可以跑桌面端单测和鸿蒙打包脚本的离线检查。不能在普通 Linux 开发机上代替鸿蒙真机安装、麦克风授权或应用市场审核。
