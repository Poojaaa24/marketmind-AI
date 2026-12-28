import joblib
import pandas as pd
import numpy as np

from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

# 1. Load sales history
df = pd.read_csv("data/sales_history.csv")

df["Date"] = pd.to_datetime(df["Date"])

# 2. Sort data
df = df.sort_values(["Product", "Date"]).copy()

# 3. Create date features
df["DayOfWeek"] = df["Date"].dt.day_of_week
df["Month"] = df["Date"].dt.month
df["IsWeekend"] = (df["DayOfWeek"] >= 5).astype(int)

# 4. Create historical sales features
grouped = df.groupby("Product")["Units_Sold"]

df["Lag_1"] = grouped.shift(1)
df["Lag_7"] = grouped.shift(7)


df["Rolling_Mean_7"] = grouped.transform(
    lambda x: x.shift(1).rolling(7).mean()
)

# 5. Remove rows without historical data
df = df.dropna().copy()

# 6. Select model features
features = [
    "Product",
    "DayOfWeek",
    "Month",
    "IsWeekend",
    "Lag_1",
    "Lag_7",
    "Rolling_Mean_7"
]

target = "Units_Sold"

# Convert product names into numeric columns
X = pd.get_dummies(df[features], columns=["Product"], dtype=int)
y = df[target]

# 7. Split data chronologically (not randomly)
split_date = df["Date"].sort_values().unique()[
    int(len(df["Date"].unique()) * 0.8)
]

train_mask = df["Date"] < split_date
test_mask = df["Date"] >= split_date

X_train = X.loc[train_mask]
X_test = X.loc[test_mask]

y_train = y.loc[train_mask]
y_test = y.loc[test_mask]

# 8. Train Random Forest
model = RandomForestRegressor(
    n_estimators=100,
    random_state=42
)

model.fit(X_train, y_train)

# 9. Make predictions on test data
predictions = model.predict(X_test)

# 10. Evaluate model
mae = mean_absolute_error(y_test, predictions)
rmse = np.sqrt(mean_squared_error(y_test, predictions))

print("\n--- MARKETMIND AI MODEL RESULTS ---")

print("Training records:", len(X_train))
print("Testing records:", len(X_test))

print(f"Mean Absolute Error (MAE): {mae:.2f}")
print(f"Root Mean Squared Error (RMSE): {rmse:.2f}")

print("\nModel training completed successfully!")
# Save trained model and feature information
joblib.dump(
    {
        "model": model,
        "feature_columns": X.columns.tolist(),
        "products": sorted(df["Product"].unique())
    },
    "marketmind_model.joblib"
)

print("Model saved successfully!")
