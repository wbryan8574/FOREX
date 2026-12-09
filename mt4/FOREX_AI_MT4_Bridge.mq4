//+------------------------------------------------------------------+
//| FOREX AI MT4 Bridge EA                                            |
//| HFM MT4 account telemetry + explicitly approved trade execution.  |
//| No broker password is read, requested, or transmitted.           |
//+------------------------------------------------------------------+
#property strict
#property version "2.00"
#property description "FOREX AI MT4 HTTPS bridge. Execution disabled by default."

input string ApiBaseUrl = "https://forex-ai-w-bryan-8574-2.vercel.app";
input string PairingCode = "";
input string PrimarySymbol = "EURUSD";
input string GoldSymbol = "XAUUSD";
input bool MonitorGold = true;
input bool EnableExecution = false;
input bool AllowLiveAccountExecution = false;
input double MaxRiskPercent = 0.5;
input int ReportIntervalSeconds = 30;
input int MaxSpreadPoints = 40;
input int SlippagePoints = 20;
input int MagicNumber = 857412;
input int HttpTimeoutMs = 12000;

string TOKEN_FILE = "FOREX_AI_MT4_TOKEN.dat";
string g_token = "";
bool g_pairingOk = false;
datetime g_lastHeartbeat = 0;
int g_serverUtcOffset = 0;
int g_lastHttpStatus = 0;

string EscapeJson(string value)
{
   StringReplace(value, "\\", "\\\\");
   StringReplace(value, "\"", "\\\"");
   StringReplace(value, "\r", "");
   StringReplace(value, "\n", "\\n");
   return value;
}

string JsonString(string json, string key)
{
   string marker = "\"" + key + "\"";
   int p = StringFind(json, marker);
   if(p < 0) return "";
   p += StringLen(marker);
   while(p < StringLen(json))
   {
      int ch = StringGetCharacter(json,p);
      if(ch!=' ' && ch!='\t' && ch!='\r' && ch!='\n') break;
      p++;
   }
   if(p >= StringLen(json) || StringGetCharacter(json,p)!=':') return "";
   p++;
   while(p < StringLen(json))
   {
      int ch = StringGetCharacter(json,p);
      if(ch!=' ' && ch!='\t' && ch!='\r' && ch!='\n') break;
      p++;
   }
   if(p >= StringLen(json) || StringGetCharacter(json,p)!='\"') return "";
   p++;
   string out = "";
   bool escaped = false;
   while(p < StringLen(json))
   {
      int ch = StringGetCharacter(json,p);
      if(ch=='\"' && !escaped) break;
      if(ch=='\\' && !escaped) escaped = true;
      else escaped = false;
      out += StringSubstr(json,p,1);
      p++;
   }
   StringReplace(out,"\\\"","\"");
   StringReplace(out,"\\\\","\\");
   return out;
}

double JsonNumber(string json, string key)
{
   string marker="\"" + key + "\":";
   int p=StringFind(json,marker);
   if(p<0) return 0;
   p+=StringLen(marker);
   while(p<StringLen(json) && StringGetCharacter(json,p)==' ') p++;
   int e=p;
   while(e<StringLen(json))
   {
      int c=StringGetCharacter(json,e);
      if((c>='0'&&c<='9')||c=='-'||c=='.') e++; else break;
   }
   return StringToDouble(StringSubstr(json,p,e-p));
}

bool HttpRequest(string method,string path,string body,string &response,string bearer="")
{
   string url=ApiBaseUrl+path;
   string headers="Accept: application/json\r\nContent-Type: application/json\r\n";
   if(bearer!="") headers+="Authorization: Bearer "+bearer+"\r\n";
   string requestId=IntegerToString((int)TimeLocal())+"-"+IntegerToString((int)GetTickCount())+"-"+IntegerToString(MathRand());
   headers+="X-FOREX-Request-ID: "+requestId+"\r\n";
   headers+="X-FOREX-Timestamp: "+IntegerToString((int)TimeGMT())+"000\r\n";
   char data[],result[];
   if(method=="GET") ArrayResize(data,0);
   else
   {
      StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
      if(ArraySize(data)>0) ArrayResize(data,ArraySize(data)-1);
   }
   string responseHeaders;
   ResetLastError();
   int status=WebRequest(method,url,headers,HttpTimeoutMs,data,result,responseHeaders);
   g_lastHttpStatus=status;
   if(status==-1)
   {
      Print("FOREX AI bridge HTTP error: ",GetLastError(),". Add the exact dashboard URL to MT4 WebRequest allowlist.");
      return false;
   }
   response=CharArrayToString(result,0,-1,CP_UTF8);
   if(status<200||status>=300)
   {
      Print("FOREX AI bridge returned HTTP ",status,": ",StringSubstr(response,0,400));
      return false;
   }
   return true;
}

bool LoadToken()
{
   int h=FileOpen(TOKEN_FILE,FILE_READ|FILE_TXT|FILE_ANSI);
   if(h==INVALID_HANDLE) return false;
   g_token=FileReadString(h);
   FileClose(h);
   return (StringLen(g_token)>=32);
}

bool SaveToken(string token)
{
   int h=FileOpen(TOKEN_FILE,FILE_WRITE|FILE_TXT|FILE_ANSI);
   if(h==INVALID_HANDLE) { Print("Cannot save local FOREX AI terminal token. Error ",GetLastError()); return false; }
   FileWriteString(h,token);
   FileFlush(h);
   FileClose(h);
   g_token=token;
   return true;
}

bool PairTerminal()
{
   if(StringLen(PairingCode)<20)
   {
      Print("FOREX AI: no local terminal token and no valid one-time pairing code. Create a code in the dashboard first.");
      return false;
   }
   string body="{"+
      "\"pairingCode\":\""+EscapeJson(PairingCode)+"\","+
      "\"accountNumber\":\""+IntegerToString(AccountNumber())+"\","+
      "\"serverName\":\""+EscapeJson(AccountServer())+"\","+
      "\"brokerCompany\":\""+EscapeJson(AccountCompany())+"\","+
      "\"accountCurrency\":\""+EscapeJson(AccountCurrency())+"\"}";
   string response;
   if(!HttpRequest("POST","/api/mt4/pair/complete",body,response)) return false;
   string token=JsonString(response,"terminalToken");
   if(StringLen(token)<32)
   {
      // Never print the full response because a successful response contains
      // the terminal credential. Log only safe diagnostic fields.
      string apiError=JsonString(response,"error");
      string apiMessage=JsonString(response,"message");
      Print("FOREX AI: pairing response has no terminalToken. HTTP=",g_lastHttpStatus,
         " error=",StringSubstr(apiError,0,180),
         " message=",StringSubstr(apiMessage,0,180),
         " bodyPrefix=",StringSubstr(response,0,80));
      return false;
   }
   if(!SaveToken(token)) return false;
   Print("FOREX AI MT4 terminal paired. Token stored locally in MQL4/Files. Remove the PairingCode input after pairing.");
   return true;
}

string PositionsJson()
{
   string json="[";
   bool first=true;
   for(int i=0;i<OrdersTotal();i++)
   {
      if(!OrderSelect(i,SELECT_BY_POS,MODE_TRADES)) continue;
      if(!first) json+=",";
      first=false;
      string type="OTHER";
      if(OrderType()==OP_BUY) type="BUY";
      if(OrderType()==OP_SELL) type="SELL";
      if(OrderType()==OP_BUYLIMIT) type="BUY_LIMIT";
      if(OrderType()==OP_SELLLIMIT) type="SELL_LIMIT";
      if(OrderType()==OP_BUYSTOP) type="BUY_STOP";
      if(OrderType()==OP_SELLSTOP) type="SELL_STOP";
      json+="{"+
         "\"ticket\":"+IntegerToString(OrderTicket())+","+
         "\"symbol\":\""+EscapeJson(OrderSymbol())+"\","+
         "\"type\":\""+type+"\","+
         "\"lots\":"+DoubleToString(OrderLots(),2)+","+
         "\"openPrice\":"+DoubleToString(OrderOpenPrice(),(int)MarketInfo(OrderSymbol(),MODE_DIGITS))+","+
         "\"stopLoss\":"+DoubleToString(OrderStopLoss(),(int)MarketInfo(OrderSymbol(),MODE_DIGITS))+","+
         "\"takeProfit\":"+DoubleToString(OrderTakeProfit(),(int)MarketInfo(OrderSymbol(),MODE_DIGITS))+","+
         "\"profit\":"+DoubleToString(OrderProfit()+OrderSwap()+OrderCommission(),2)+"}";
      if(StringLen(json)>90000) break;
   }
   return json+"]";
}


string InstrumentQuoteJson(string requestedSymbol)
{
   string symbol=StringTrimLeft(StringTrimRight(requestedSymbol));
   if(symbol=="") return "{}";
   bool selected=SymbolSelect(symbol,true);
   double bid=MarketInfo(symbol,MODE_BID);
   double ask=MarketInfo(symbol,MODE_ASK);
   int digits=(int)MarketInfo(symbol,MODE_DIGITS);
   double point=MarketInfo(symbol,MODE_POINT);
   datetime quoteTime=(datetime)MarketInfo(symbol,MODE_TIME);
   bool available=(selected && bid>0 && ask>0 && quoteTime>0);
   return "{"
      +"\"symbol\":\""+EscapeJson(symbol)+"\","
      +"\"available\":"+(available?"true":"false")+","
      +"\"bid\":"+DoubleToString(bid,digits)+","
      +"\"ask\":"+DoubleToString(ask,digits)+","
      +"\"spreadPoints\":"+DoubleToString(MarketInfo(symbol,MODE_SPREAD),1)+","
      +"\"digits\":"+IntegerToString(digits)+","
      +"\"point\":"+DoubleToString(point,10)+","
      +"\"quoteTime\":"+IntegerToString((int)quoteTime)+","
      +"\"tradeAllowed\":"+(MarketInfo(symbol,MODE_TRADEALLOWED)>0?"true":"false")
      +"}";
}

string InstrumentQuotesJson()
{
   string json="["+InstrumentQuoteJson(PrimarySymbol);
   if(MonitorGold && StringCompare(PrimarySymbol,GoldSymbol,false)!=0)
      json+=","+InstrumentQuoteJson(GoldSymbol);
   return json+"]";
}

bool SendHeartbeat()
{
   string symbol=Symbol();
   double margin=AccountMargin();
   double marginLevel=margin>0?(AccountEquity()/margin)*100.0:0.0;
   string snapshot="{"+
      "\"connected\":"+ (IsConnected()?"true":"false")+","+
      "\"tradeAllowed\":"+ (IsTradeAllowed()?"true":"false")+","+
      "\"expertEnabled\":"+ (IsExpertEnabled()?"true":"false")+","+
      "\"balance\":"+DoubleToString(AccountBalance(),2)+","+
      "\"equity\":"+DoubleToString(AccountEquity(),2)+","+
      "\"margin\":"+DoubleToString(margin,2)+","+
      "\"freeMargin\":"+DoubleToString(AccountFreeMargin(),2)+","+
      "\"marginLevel\":"+DoubleToString(marginLevel,2)+","+
      "\"symbol\":\""+EscapeJson(symbol)+"\","+
      "\"bid\":"+DoubleToString(MarketInfo(symbol,MODE_BID),Digits)+","+
      "\"ask\":"+DoubleToString(MarketInfo(symbol,MODE_ASK),Digits)+","+
      "\"spreadPoints\":"+DoubleToString(MarketInfo(symbol,MODE_SPREAD),1)+","+
      "\"digits\":"+IntegerToString(Digits)+","+
      "\"leverage\":"+IntegerToString(AccountLeverage())+","+
      "\"positions\":"+PositionsJson()+","+
      "\"instruments\":"+InstrumentQuotesJson()+"}";
   string body="{\"account\":{\"accountNumber\":\""+IntegerToString(AccountNumber())+
      "\",\"serverName\":\""+EscapeJson(AccountServer())+
      "\",\"brokerCompany\":\""+EscapeJson(AccountCompany())+
      "\"},\"snapshot\":"+snapshot+"}";
   string response;
   bool ok=HttpRequest("POST","/api/mt4/heartbeat",body,response,g_token);
   if(ok) { g_lastHeartbeat=TimeCurrent(); Print("FOREX AI MT4 heartbeat accepted."); }
   return ok;
}

int FindCommandTicket(string commandId)
{
   string marker="FXAI:"+StringSubstr(commandId,0,24);
   for(int i=OrdersTotal()-1;i>=0;i--)
   {
      if(OrderSelect(i,SELECT_BY_POS,MODE_TRADES) && OrderMagicNumber()==MagicNumber && StringFind(OrderComment(),marker)>=0) return OrderTicket();
   }
   for(int j=OrdersHistoryTotal()-1;j>=0;j--)
   {
      if(OrderSelect(j,SELECT_BY_POS,MODE_HISTORY) && OrderMagicNumber()==MagicNumber && StringFind(OrderComment(),marker)>=0) return OrderTicket();
   }
   return 0;
}

void Acknowledge(string commandId,string status,int ticket,string message)
{
   string body="{\"commandId\":\""+EscapeJson(commandId)+"\",\"status\":\""+status+
      "\",\"ticket\":"+IntegerToString(ticket)+",\"message\":\""+EscapeJson(message)+"\"}";
   string response;
   HttpRequest("POST","/api/mt4/commands/ack",body,response,g_token);
}

void PollApprovedCommand()
{
   string response;
   if(!HttpRequest("GET","/api/mt4/commands/poll","",response,g_token)) return;
   int p=StringFind(response,"\"command\":");
   if(p<0 || StringFind(response,"\"command\":null")>=0) return;
   string cmd=StringSubstr(response,p);
   string id=JsonString(cmd,"id");
   string symbol=JsonString(cmd,"symbol");
   string side=JsonString(cmd,"side");
   double lots=JsonNumber(cmd,"lots");
   double sl=JsonNumber(cmd,"stop_loss");
   double tp=JsonNumber(cmd,"take_profit");
   double maxEntry=JsonNumber(cmd,"max_entry_price");
   double approvedRisk=JsonNumber(cmd,"planned_risk_cash");
   double approvedEquity=JsonNumber(cmd,"equity_at_approval");
   if(id==""||symbol==""||lots<=0||sl<=0||tp<=0||maxEntry<=0) return;

   if(!EnableExecution) { Print("FOREX AI: approved instruction ",id," is queued, but EA execution is disabled."); return; }
   if(IsDemo()==false && !AllowLiveAccountExecution) { Acknowledge(id,"rejected",0,"Live-account execution is disabled in EA inputs."); return; }
   if(!IsTradeAllowed()||!IsConnected()||!IsExpertEnabled()) { Acknowledge(id,"rejected",0,"Terminal trading permission or connection unavailable."); return; }
   int existingTicket=FindCommandTicket(id);
   if(existingTicket>0) { Acknowledge(id,"executed",existingTicket,"Previously executed command detected; duplicate submission prevented."); return; }
   if(side!="BUY"&&side!="SELL") { Acknowledge(id,"rejected",0,"Unsupported order side."); return; }
   if(!MarketInfo(symbol,MODE_TRADEALLOWED)) { Acknowledge(id,"rejected",0,"Broker does not allow trading this symbol."); return; }

   int digits=(int)MarketInfo(symbol,MODE_DIGITS);
   double point=MarketInfo(symbol,MODE_POINT);
   double bid=MarketInfo(symbol,MODE_BID), ask=MarketInfo(symbol,MODE_ASK);
   datetime quoteTime=(datetime)MarketInfo(symbol,MODE_TIME);
   double spread=MarketInfo(symbol,MODE_SPREAD);
   double tickSize=MarketInfo(symbol,MODE_TICKSIZE)*point;
   double tickValue=MarketInfo(symbol,MODE_TICKVALUE);
   double minLot=MarketInfo(symbol,MODE_MINLOT), maxLot=MarketInfo(symbol,MODE_MAXLOT), lotStep=MarketInfo(symbol,MODE_LOTSTEP);
   int stopLevel=(int)MarketInfo(symbol,MODE_STOPLEVEL);
   int freezeLevel=(int)MarketInfo(symbol,MODE_FREEZELEVEL);
   int type=(side=="BUY"?OP_BUY:OP_SELL);
   double price=(side=="BUY"?ask:bid);
   int quoteAge=(int)(TimeGMT()+g_serverUtcOffset-quoteTime);
   if(price<=0||point<=0||tickSize<=0||tickValue<=0||lotStep<=0||quoteTime<=0||quoteAge<0||quoteAge>30) { Acknowledge(id,"rejected",0,"Invalid broker quote or contract metadata."); return; }
   if(spread>MaxSpreadPoints) { Acknowledge(id,"rejected",0,"Spread exceeds the EA limit."); return; }
   if(side=="BUY" && (price>maxEntry || sl>=price || tp<=price)) { Acknowledge(id,"rejected",0,"BUY quote moved outside approved entry or invalid SL/TP."); return; }
   if(side=="SELL" && (price<maxEntry || sl<=price || tp>=price)) { Acknowledge(id,"rejected",0,"SELL quote moved outside approved entry or invalid SL/TP."); return; }
   if(lots<minLot||lots>maxLot||MathAbs(lots/lotStep-MathRound(lots/lotStep))>0.0001) { Acknowledge(id,"rejected",0,"Lot size violates broker min/max/step."); return; }
   if(MathAbs(price-sl)<MathMax(stopLevel,freezeLevel)*point||MathAbs(price-tp)<MathMax(stopLevel,freezeLevel)*point) { Acknowledge(id,"rejected",0,"Stop-loss or take-profit violates broker stop level."); return; }
   double riskPerLot=MathAbs(price-sl)/tickSize*tickValue;
   double actualRisk=riskPerLot*lots;
   double equity=AccountEquity();
   if(equity<=0||actualRisk>equity*MaxRiskPercent/100.0+0.000001||actualRisk>approvedRisk*1.02||MathAbs(equity-approvedEquity)>approvedEquity*0.01)
   { Acknowledge(id,"rejected",0,"Live risk/equity check exceeds approved limits."); return; }
   double freeAfter=AccountFreeMarginCheck(symbol,type,lots);
   if(freeAfter<=0) { Acknowledge(id,"rejected",0,"Insufficient free margin."); return; }

   string comment="FXAI:"+StringSubstr(id,0,24);
   int ticket=OrderSend(symbol,type,lots,NormalizeDouble(price,digits),SlippagePoints,
      NormalizeDouble(sl,digits),NormalizeDouble(tp,digits),comment,MagicNumber,0,clrNONE);
   if(ticket<0) { int err=GetLastError(); Acknowledge(id,"rejected",0,"OrderSend failed. MT4 error "+IntegerToString(err)); ResetLastError(); return; }
   if(!OrderSelect(ticket,SELECT_BY_TICKET))
   { Acknowledge(id,"rejected",ticket,"Order opened but could not be selected for protection verification. Check terminal immediately."); return; }
   if(OrderStopLoss()<=0||OrderTakeProfit()<=0)
   {
      double closePrice=(OrderType()==OP_BUY?MarketInfo(symbol,MODE_BID):MarketInfo(symbol,MODE_ASK));
      bool closed=OrderClose(ticket,OrderLots(),closePrice,SlippagePoints,clrNONE);
      if(closed) Acknowledge(id,"rejected",ticket,"Broker did not retain protective SL/TP. Position was immediately closed.");
      else Acknowledge(id,"rejected",ticket,"CRITICAL: broker order lacks verified SL/TP and automatic close failed. Check terminal immediately. Close error "+IntegerToString(GetLastError()));
      return;
   }
   Acknowledge(id,"executed",ticket,"Broker accepted order with verified SL and TP. Planned risk is not guaranteed.");
   Print("FOREX AI: approved order executed. Ticket=",ticket," command=",id);
}

int OnInit()
{
   if(IsTesting()) { Print("FOREX AI bridge requires a live demo terminal; WebRequest is unavailable in Strategy Tester."); return INIT_FAILED; }
   if(ReportIntervalSeconds<10||MaxRiskPercent<=0||MaxRiskPercent>0.5) { Print("Invalid polling interval or risk cap. Maximum allowed is 0.5%."); return INIT_PARAMETERS_INCORRECT; }
   MathSrand((int)TimeLocal());
   g_serverUtcOffset=(int)(TimeCurrent()-TimeGMT());

   // Reuse the locally stored terminal token on every normal restart.
   // If the server explicitly rejects it, allow a fresh owner-authorized
   // one-time pairing challenge to renew the token for this same account.
   if(LoadToken())
   {
      bool tokenAccepted=SendHeartbeat();
      if(tokenAccepted) g_pairingOk=true;
      else if(g_lastHttpStatus==401)
      {
         Print("FOREX AI: saved terminal token was rejected or revoked. Attempting secure re-pair with the supplied one-time code.");
         FileDelete(TOKEN_FILE);
         g_token="";
         if(StringLen(PairingCode)>=20) g_pairingOk=PairTerminal();
         else Print("FOREX AI: generate a fresh one-time code in the dashboard and enter it in PairingCode to renew this terminal.");
      }
      else
      {
         // Temporary network/server errors must not remove an otherwise valid
         // locally stored token or cause the EA to detach from the chart.
         g_pairingOk=true;
         Print("FOREX AI: saved terminal token found. Initial heartbeat could not be confirmed; the EA will retry automatically.");
      }
   }
   else
   {
      g_pairingOk=PairTerminal();
   }

   // Keep the EA loaded while pairing is pending. INIT_FAILED makes MT4
   // unload the EA and prevents timer-based retries.
   EventSetTimer(ReportIntervalSeconds);
   if(!g_pairingOk)
   {
      Print("FOREX AI: NOT PAIRED. EA will stay attached and retry. Check WebRequest permission and enter a fresh dashboard pairing code in PairingCode.");
      Comment("FOREX AI MT4 BRIDGE\nStatus: WAITING FOR PAIRING\nExecution: DISABLED\nEnter a fresh PairingCode in EA Inputs, then click OK.");
      return INIT_SUCCEEDED;
   }
   SendHeartbeat();
   Comment("FOREX AI MT4 BRIDGE\nStatus: CONNECTING\nExecution: DISABLED");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason) { EventKillTimer(); Comment(""); }

void OnTimer()
{
   // Retry pairing while attached. No command polling occurs without a token.
   if(g_token=="")
   {
      if(StringLen(PairingCode)>=20)
      {
         Print("FOREX AI: retrying one-time terminal pairing...");
         g_pairingOk=PairTerminal();
         if(g_pairingOk) SendHeartbeat();
      }
      Comment("FOREX AI MT4 BRIDGE\nStatus: ",g_pairingOk?"CONNECTING":"WAITING FOR PAIRING",
         "\nTerminal: ",AccountCompany()," / ",AccountServer(),
         "\nExecution: DISABLED");
      return;
   }

   bool heartbeatOk=SendHeartbeat();
   if(!heartbeatOk && g_lastHttpStatus==401)
   {
      Print("FOREX AI: server rejected the saved token. Clearing it and attempting re-pair.");
      FileDelete(TOKEN_FILE);
      g_token="";
      g_pairingOk=false;
      if(StringLen(PairingCode)>=20)
      {
         g_pairingOk=PairTerminal();
         if(g_pairingOk) heartbeatOk=SendHeartbeat();
      }
   }
   if(heartbeatOk && EnableExecution) PollApprovedCommand();
   Comment("FOREX AI MT4 BRIDGE\nConnected: ",heartbeatOk?"YES":"NO",
      "\nAccount: ",AccountCompany()," / ",AccountServer(),
      "\nPairing: ",g_pairingOk?"PAIRED":"WAITING",
      "\nExecution: ",EnableExecution?"ENABLED":"DISABLED",
      "\nMax planned risk: ",DoubleToString(MaxRiskPercent,2),"%");
}
