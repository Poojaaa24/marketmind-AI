
import pandas as pd
import joblib

# Load the saved ML model
saved_data = joblib.load("marketmind_model.joblib")

model = saved_data["model"]
feature_columns = saved_data["feature_columns"]
products = saved_data["products"]

# Load historical sales
df = pd.read_csv("data/sales_history.csv")
df["Date"] = pd.to_datetime(df["Date"])

# Store historical units sold for each product
history = {}

for product in products:
    product_data = df[df["Product"] == product]
    history[product] = product_data["Units_Sold"].tolist()

# Generate the next 7 dates
last_date = df["Date"].max()

future_dates = pd.date_range(
    start=last_date + pd.Timedelta(days=1),
    periods=7,
    freq="D"
)

forecasts = []

# Predict each product
for product in products:

    sales_history = history[product].copy()

    for date in future_dates:

        day_of_week = date.day_of_week
        month = date.month
        is_weekend = int(day_of_week >= 5)

        input_data = pd.DataFrame([{
            "Product": product,
            "DayOfWeek": day_of_week,
            "Month": month,
            "IsWeekend": is_weekend,
            "Lag_1": sales_history[-1],
            "Lag_7": sales_history[-7],
            "Rolling_Mean_7": sum(sales_history[-7:]) / 7
        }])

        input_data = pd.get_dummies(
            input_data,
            columns=["Product"],
            dtype=int
        )

        input_data = input_data.reindex(
            columns=feature_columns,
            fill_value=0
        )

        prediction = max(
            0,
            model.predict(input_data)[0]
        )

        forecasts.append({
            "Date": date.date(),
            "Product": product,
            "Predicted_Units": round(prediction, 2)
        })

        # Use today's prediction for tomorrow's forecast
        sales_history.append(prediction)

# Display and save results
forecast_df = pd.DataFrame(forecasts)

print("\n--- MARKETMIND AI: 7-DAY FORECAST ---")
print(forecast_df.to_string(index=False))

forecast_df.to_csv(
    "data/7_day_forecast.csv",
    index=False
)

print("\nForecast generated successfully!")
print("Total predictions:", len(forecast_df))
