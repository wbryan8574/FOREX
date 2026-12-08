//+------------------------------------------------------------------+
//| FOREX AI - HFM MT4 read-only connector                            |
//| Phase 1: local terminal/account diagnostics only.                 |
//| This EA DOES NOT send, modify, or close trading orders.           |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#property description "Read-only MT4 diagnostics for FOREX AI. No trading functions."

extern int ReportIntervalSeconds = 30;
extern bool ShowChartStatus = true;

string BoolText(bool value)
{
   return(value ? "true" : "false");
}

string MaskLogin(int login)
{
   string value = IntegerToString(login);
   int length = StringLen(value);
   if(length <= 2) return("**");
   string masked = StringSubstr(value, 0, 1);
   for(int i = 0; i < length - 2; i++) masked += "*";
   masked += StringSubstr(value, length - 1, 1);
   return(masked);
}

int OnInit()
{
   if(ReportIntervalSeconds < 5)
   {
      Print("FOREX AI: ReportIntervalSeconds must be at least 5.");
      return(INIT_PARAMETERS_INCORRECT);
   }

   EventSetTimer(ReportIntervalSeconds);
   Print("FOREX AI MT4 read-only connector started. Trading is NOT enabled.");
   ReportSnapshot();
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
   Print("FOREX AI MT4 read-only connector stopped. Reason=", reason);
}

void OnTimer()
{
   ReportSnapshot();
}

void ReportSnapshot()
{
   string server = AccountServer();
   string company = AccountCompany();
   string currency = AccountCurrency();
   int login = AccountNumber();
   int leverage = AccountLeverage();
   double balance = AccountBalance();
   double equity = AccountEquity();
   double margin = AccountMargin();
   double freeMargin = AccountFreeMargin();
   double marginLevel = 0.0;
   if(margin > 0.0) marginLevel = (equity / margin) * 100.0;

   int totalOrders = OrdersTotal();
   int marketOrders = 0;
   int pendingOrders = 0;

   string report = "FOREX AI MT4 READ-ONLY SNAPSHOT\n";
   report += "Server time: " + TimeToString(TimeCurrent(), TIME_DATE|TIME_SECONDS) + "\n";
   report += "Company: " + company + "\n";
   report += "Server: " + server + "\n";
   report += "Login (masked): " + MaskLogin(login) + "\n";
   report += "Currency: " + currency + " | Leverage: 1:" + IntegerToString(leverage) + "\n";
   report += "Balance: " + DoubleToString(balance, 2) + " | Equity: " + DoubleToString(equity, 2) + "\n";
   report += "Margin: " + DoubleToString(margin, 2) + " | Free margin: " + DoubleToString(freeMargin, 2) + "\n";
   report += "Margin level: " + DoubleToString(marginLevel, 2) + "%\n";
   report += "Orders total: " + IntegerToString(totalOrders) + "\n";
   report += "Terminal connected: " + BoolText(IsConnected()) + "\n";
   report += "Terminal trade allowed: " + BoolText(IsTradeAllowed()) + "\n";
   report += "Expert trading enabled: " + BoolText(IsExpertEnabled()) + "\n";
   report += "EXECUTION: DISABLED (READ ONLY)";

   Print(report);
   if(ShowChartStatus) Comment(report);

   for(int index = 0; index < totalOrders; index++)
   {
      if(!OrderSelect(index, SELECT_BY_POS, MODE_TRADES))
      {
         Print("FOREX AI: Could not select order at index ", index,
               ". Error=", GetLastError());
         ResetLastError();
         continue;
      }

      int type = OrderType();
      bool isMarket = (type == OP_BUY || type == OP_SELL);
      if(isMarket) marketOrders++;
      else pendingOrders++;

      string side = "UNKNOWN";
      if(type == OP_BUY) side = "BUY";
      if(type == OP_SELL) side = "SELL";
      if(type == OP_BUYLIMIT) side = "BUY LIMIT";
      if(type == OP_SELLLIMIT) side = "SELL LIMIT";
      if(type == OP_BUYSTOP) side = "BUY STOP";
      if(type == OP_SELLSTOP) side = "SELL STOP";

      int digits = (int)MarketInfo(OrderSymbol(), MODE_DIGITS);
      double netProfit = OrderProfit() + OrderSwap() + OrderCommission();
      Print("FOREX AI ORDER | ticket=", OrderTicket(),
            " | symbol=", OrderSymbol(),
            " | type=", side,
            " | lots=", DoubleToString(OrderLots(), 2),
            " | open=", DoubleToString(OrderOpenPrice(), digits),
            " | SL=", DoubleToString(OrderStopLoss(), digits),
            " | TP=", DoubleToString(OrderTakeProfit(), digits),
            " | floating P/L=", DoubleToString(netProfit, 2),
            " | open time=", TimeToString(OrderOpenTime(), TIME_DATE|TIME_SECONDS));
   }

   string symbol = Symbol();
   int symbolDigits = (int)MarketInfo(symbol, MODE_DIGITS);
   double point = MarketInfo(symbol, MODE_POINT);
   double tickSize = MarketInfo(symbol, MODE_TICKSIZE);
   double tickValue = MarketInfo(symbol, MODE_TICKVALUE);
   double minLot = MarketInfo(symbol, MODE_MINLOT);
   double maxLot = MarketInfo(symbol, MODE_MAXLOT);
   double lotStep = MarketInfo(symbol, MODE_LOTSTEP);
   int stopLevel = (int)MarketInfo(symbol, MODE_STOPLEVEL);
   int freezeLevel = (int)MarketInfo(symbol, MODE_FREEZELEVEL);
   double spreadPoints = MarketInfo(symbol, MODE_SPREAD);

   Print("FOREX AI SYMBOL | symbol=", symbol,
         " | bid=", DoubleToString(MarketInfo(symbol, MODE_BID), symbolDigits),
         " | ask=", DoubleToString(MarketInfo(symbol, MODE_ASK), symbolDigits),
         " | spread(points)=", DoubleToString(spreadPoints, 1),
         " | digits=", symbolDigits,
         " | point=", DoubleToString(point, symbolDigits),
         " | tick size=", DoubleToString(tickSize, symbolDigits),
         " | tick value=", DoubleToString(tickValue, 5),
         " | min lot=", DoubleToString(minLot, 2),
         " | max lot=", DoubleToString(maxLot, 2),
         " | lot step=", DoubleToString(lotStep, 3),
         " | stop level(points)=", stopLevel,
         " | freeze level(points)=", freezeLevel);

   Print("FOREX AI ORDER COUNTS | market=", marketOrders,
         " | pending=", pendingOrders,
         " | total=", totalOrders,
         " | snapshot complete.");
}

// Deliberately absent: OrderSend, OrderModify, OrderClose, WebRequest,
// or any other trade execution / modification / remote-command code.
// This file is diagnostic only. Do not use it for live trading.
