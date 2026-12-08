//+------------------------------------------------------------------+
//| FOREX AI - HFM MT5 read-only connector                            |
//| Phase 1: local terminal/account diagnostics only.                 |
//| This EA DOES NOT send, modify, or close trading orders.           |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#property description "Read-only MT5 diagnostics for FOREX AI integration. No trading functions."

input int ReportIntervalSeconds = 30;
input bool ShowChartStatus = true;

string BoolText(const bool value) { return value ? "true" : "false"; }

int OnInit()
{
   if(ReportIntervalSeconds < 5)
   {
      Print("FOREX AI: ReportIntervalSeconds must be at least 5.");
      return INIT_PARAMETERS_INCORRECT;
   }
   EventSetTimer(ReportIntervalSeconds);
   Print("FOREX AI read-only connector started. Trading is NOT enabled.");
   ReportSnapshot();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
   Print("FOREX AI read-only connector stopped. Reason=", reason);
}

void OnTimer()
{
   ReportSnapshot();
}

void ReportSnapshot()
{
   string server = AccountInfoString(ACCOUNT_SERVER);
   string company = AccountInfoString(ACCOUNT_COMPANY);
   string currency = AccountInfoString(ACCOUNT_CURRENCY);
   long login = AccountInfoInteger(ACCOUNT_LOGIN);
   long leverage = AccountInfoInteger(ACCOUNT_LEVERAGE);
   long trade_allowed = AccountInfoInteger(ACCOUNT_TRADE_ALLOWED);
   long expert_allowed = AccountInfoInteger(ACCOUNT_TRADE_EXPERT);
   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   double margin = AccountInfoDouble(ACCOUNT_MARGIN);
   double free_margin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
   double margin_level = AccountInfoDouble(ACCOUNT_MARGIN_LEVEL);
   int positions = PositionsTotal();

   string report = "FOREX AI MT5 READ-ONLY SNAPSHOT\n";
   report += "Time: " + TimeToString(TimeTradeServer(), TIME_DATE|TIME_SECONDS) + "\n";
   report += "Company: " + company + "\n";
   report += "Server: " + server + "\n";
   report += "Login: " + IntegerToString(login) + "\n";
   report += "Currency: " + currency + " | Leverage: 1:" + IntegerToString(leverage) + "\n";
   report += "Balance: " + DoubleToString(balance, 2) + " | Equity: " + DoubleToString(equity, 2) + "\n";
   report += "Margin: " + DoubleToString(margin, 2) + " | Free margin: " + DoubleToString(free_margin, 2) + "\n";
   report += "Margin level: " + DoubleToString(margin_level, 2) + "%\n";
   report += "Positions: " + IntegerToString(positions) + "\n";
   report += "Terminal trade allowed: " + BoolText(trade_allowed != 0) + "\n";
   report += "Expert trading allowed: " + BoolText(expert_allowed != 0) + "\n";
   report += "EXECUTION: DISABLED (READ ONLY)";

   Print(report);
   if(ShowChartStatus)
      Comment(report);

   for(int index = 0; index < positions; index++)
   {
      ulong ticket = PositionGetTicket(index);
      if(ticket == 0)
         continue;
      string symbol = PositionGetString(POSITION_SYMBOL);
      long type = PositionGetInteger(POSITION_TYPE);
      double volume = PositionGetDouble(POSITION_VOLUME);
      double open_price = PositionGetDouble(POSITION_PRICE_OPEN);
      double stop_loss = PositionGetDouble(POSITION_SL);
      double take_profit = PositionGetDouble(POSITION_TP);
      double profit = PositionGetDouble(POSITION_PROFIT);
      Print("FOREX AI POSITION | ticket=", ticket,
            " | symbol=", symbol,
            " | side=", (type == POSITION_TYPE_BUY ? "BUY" : "SELL"),
            " | volume=", DoubleToString(volume, 2),
            " | open=", DoubleToString(open_price, (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS)),
            " | SL=", DoubleToString(stop_loss, (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS)),
            " | TP=", DoubleToString(take_profit, (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS)),
            " | floating P/L=", DoubleToString(profit, 2));
   }
}

// Intentionally no OnTick trading logic, CTrade instance, OrderSend,
// PositionModify, PositionClose, or external WebRequest in this phase.
// The authenticated HTTPS bridge will be added only after read-only
// account validation and demo-terminal checks are complete.