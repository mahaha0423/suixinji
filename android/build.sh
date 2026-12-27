#!/usr/bin/env bash
# 随心记 安卓构建工具链需求:JDK17 + aapt2/d8/apksigner/android-34(置于 tools/jdk 与 tools/bt/android-14)
# 签名:work/suixinji.keystore 不入库;口令经 KS_PASS 环境变量注入(KS_PASS=... bash build.sh;缺省交互读取)
# 随心记 打包脚本:复用 android-build 工具链,产出已签名 APK
set -e
cd /home/omp/android-build
# A4:「关于」版本与 AndroidManifest 动态一致——单一来源=Manifest,幂等注入
VER=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' src/AndroidManifest.xml | head -1)
VCODE=$(sed -n 's/.*android:versionCode="\([^"]*\)".*/\1/p' src/AndroidManifest.xml | head -1)
if [ -n "$VER" ]; then sed -i "s/关于：随心记 [0-9][0-9.]*（[0-9][0-9]*）/关于：随心记 ${VER}（${VCODE}）/g" src/assets/index.html; fi
BT=tools/bt/android-14
JDK=tools/jdk/bin
AJ=tools/plat/android-34/android.jar
W=work21
rm -rf $W; mkdir -p $W/classes $W/dex $W/gen

echo "== 1. aapt2 编译资源 =="
$BT/aapt2 compile --dir src/res -o $W/res.zip

echo "== 2. aapt2 链接(生成 R.java + 未签名 base.apk) =="
$BT/aapt2 link -o $W/base.apk \
  -I $AJ \
  --manifest src/AndroidManifest.xml \
  -R $W/res.zip \
  -A src/assets \
  --java $W/gen \
  --min-sdk-version 24 --target-sdk-version 34 \
  --auto-add-overlay

echo "== 3. javac 编译 =="
if ! $JDK/javac -source 1.8 -target 1.8 -bootclasspath $AJ \
  -classpath $AJ -d $W/classes \
  $(find src/java -name '*.java') \
  $(find $W/gen -name '*.java') 2> $W/javac.log; then
  echo "javac FAILED:"; cat $W/javac.log; exit 1
fi
grep -v 'bootstrap class path\|deprecat' $W/javac.log || true

echo "== 4. d8 打 dex =="
export PATH="$PWD/tools/jdk/bin:$PATH"
$BT/d8 --lib $AJ --min-api 24 --output $W/dex $(find $W/classes -name '*.class')

echo "== 5. 合并 dex 进 apk =="
cp $W/base.apk $W/app.apk
cd $W/dex && zip -q -j ../app.apk classes.dex && cd ../..

echo "== 6. zipalign =="
$BT/zipalign -f 4 $W/app.apk $W/aligned.apk

echo "== 7. apksigner 签名(沿用原密钥) =="
# 签名口令经 KS_PASS 环境变量注入,不落盘不入库(KS_PASS=... bash build.sh;缺省交互读取)
if [ -z "${KS_PASS:-}" ]; then printf "Keystore password: "; read -rs KS_PASS; echo; fi
$BT/apksigner sign --ks work/suixinji.keystore --ks-pass env:KS_PASS \
  --key-pass env:KS_PASS --out $W/随心记-${VER}.apk $W/aligned.apk
$BT/apksigner verify --print-certs $W/随心记-${VER}.apk 2>&1 | grep -i 'SHA-256\|Verifies' || true
echo "== DONE: $W/随心记-${VER}.apk =="
ls -la $W/随心记-${VER}.apk
