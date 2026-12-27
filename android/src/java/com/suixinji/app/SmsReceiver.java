package com.suixinji.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.telephony.SmsMessage;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 银行/支付交易短信 → 自动记账信号(进出账都识别,规则统一走 TxnParser) */
public class SmsReceiver extends BroadcastReceiver {

    private static final Pattern BANK_TAG = Pattern.compile("【([^】]{2,14})】");

    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            if (intent == null || !"android.provider.Telephony.SMS_RECEIVED".equals(intent.getAction())) return;
            Bundle extras = intent.getExtras();
            if (extras == null) return;
            Object[] pdus = (Object[]) extras.get("pdus");
            if (pdus == null || pdus.length == 0) return;
            String format = extras.getString("format");
            StringBuilder sb = new StringBuilder();
            String sender = "";
            for (Object pdu : pdus) {
                SmsMessage sms = (format != null)
                    ? SmsMessage.createFromPdu((byte[]) pdu, format)
                    : SmsMessage.createFromPdu((byte[]) pdu);
                if (sms == null) continue;
                if (sender.isEmpty()) {
                    String a = sms.getDisplayOriginatingAddress();
                    sender = a == null ? "" : a;
                }
                String body = sms.getMessageBody();
                if (body != null) sb.append(body);
            }
            String body = sb.toString().trim();
            if (body.isEmpty()) return;
            // 交易短信才处理:验证码/广告等不入账
            TxnParser.Result r = TxnParser.parse(body);
            if (r == null) {
                if (TxnParser.hasTxnSignal(body)) {
                    PayStore.logDetect(ctx, "sms", sender.isEmpty() ? "短信" : sender, body, null, "疑似交易但未解析");
                }
                return;
            }
            String merchant = r.merchant;
            if (merchant.isEmpty()) {
                Matcher tag = BANK_TAG.matcher(body);
                if (tag.find()) merchant = tag.group(1).trim();
            }
            if (merchant.isEmpty()) merchant = sender.isEmpty() ? "银行短信" : sender;
            PayStore.record(ctx, r.amount, merchant, "sms", "sms", r.dir, body, null);
            PayStore.logDetect(ctx, "sms", sender.isEmpty() ? "短信" : sender, body, r.amount,
                ("in".equals(r.dir) ? "入账 " : "支出 ") + r.amount + " · 已入识别缓存");
            SxjLog.d(ctx, "sms", "短信识别 " + ("in".equals(r.dir) ? "入账" : "支出") + " ¥" + r.amount);
        } catch (Throwable t) {
            SxjLog.e(ctx, "sms", "短信解析出错", t);
        }
    }
}
