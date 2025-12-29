import React, { useEffect, useState } from "react";
import {
  Card,
  Typography,
  Space,
  Tag,
  Button,
  message,
} from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const { Title, Text } = Typography;

const WinnersHistoryPage = () => {
  const navigate = useNavigate();

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await axios.get(
        "http://localhost:5000/api/votes/winners/history"
      );
      setHistory(res.data.history || []);
    } catch (error) {
      console.error("Fetch winners history error:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Failed to load winners history.";
      message.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  // 🔹 Back now goes to Voting Management page
  const goBack = () => {
    navigate("/voting");
  };

  const formatDateTime = (value) => {
    if (!value) return "-";
    try {
      return new Date(value).toLocaleString();
    } catch {
      return "-";
    }
  };

  return (
    <Card
      style={{
        width: "100%",
        maxWidth: 1000,
        margin: "0 auto",
        boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
      }}
    >
      <div
        style={{
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <div>
          <Title level={3} style={{ marginBottom: 0 }}>
            Winner History
          </Title>
          <Text type="secondary">
            All completed voting phases with store winners and nominee
            stats.
          </Text>
        </div>
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={goBack}
        >
          Back to Voting
        </Button>
      </div>

      {loading && <Text>Loading history...</Text>}

      {!loading && history.length === 0 && (
        <Text type="secondary">
          No completed votes found yet.
        </Text>
      )}

      {!loading &&
        history.map((entry) => (
          <Card
            key={entry.vote._id}
            type="inner"
            title={entry.vote.name}
            style={{ marginBottom: 16 }}
          >
            <Space
              direction="vertical"
              size={4}
              style={{ marginBottom: 8 }}
            >
              <Text>
                <strong>Cycle:</strong>{" "}
                {formatDateTime(entry.vote.startAt)} —{" "}
                {formatDateTime(entry.vote.endAt)}
              </Text>
              <Text>
                <strong>Locations:</strong>{" "}
                {entry.vote.locations
                  .map((loc) => loc.name)
                  .join(", ")}
              </Text>
            </Space>

            {entry.locations.length === 0 && (
              <Text type="secondary">
                No locations found for this vote.
              </Text>
            )}

            {entry.locations.map((loc) => (
              <Card
                key={loc.locationId}
                size="small"
                type="inner"
                title={`${loc.name} (${loc.code})`}
                style={{ marginBottom: 8 }}
              >
                <Text style={{ display: "block", marginBottom: 4 }}>
                  <strong>Total votes in this store:</strong>{" "}
                  {loc.totalVotes}
                </Text>

                {loc.winner ? (
                  <div style={{ marginBottom: 4 }}>
                    <Tag color="gold">Winner</Tag>{" "}
                    <Text strong>
                      {loc.winner.firstName} {loc.winner.lastName}
                    </Text>{" "}
                    <Text type="secondary">
                      ({loc.winner.employeeId})
                    </Text>
                    <Text
                      type="secondary"
                      style={{ display: "block" }}
                    >
                      Store votes:{" "}
                      <strong>{loc.winner.locationVotes}</strong> | Points:{" "}
                      <strong>{loc.winner.locationPoints}</strong> | Store
                      %:{" "}
                      <strong>
                        {loc.winner.locationPercentage.toFixed(1)}%
                      </strong>
                    </Text>
                  </div>
                ) : (
                  <Text
                    type="secondary"
                    style={{ display: "block" }}
                  >
                    No official winner announced for this store.
                  </Text>
                )}

                <Text
                  strong
                  style={{ display: "block", marginTop: 4 }}
                >
                  Nominees:
                </Text>

                {loc.nominees && loc.nominees.length > 0 ? (
                  loc.nominees.map((nom) => (
                    <div
                      key={nom._id}
                      style={{ marginTop: 4 }}
                    >
                      <Space direction="vertical" size={0}>
                        <span>
                          {loc.winner &&
                            String(loc.winner._id) ===
                              String(nom._id) && (
                              <Tag
                                color="green"
                                style={{ marginRight: 4 }}
                              >
                                Winner
                              </Tag>
                            )}
                          <Text strong>
                            {nom.firstName} {nom.lastName}
                          </Text>{" "}
                          <Text type="secondary">
                            ({nom.employeeId})
                          </Text>
                        </span>
                        <Text type="secondary">
                          Store votes:{" "}
                          <strong>{nom.locationVotes}</strong> | Points:{" "}
                          <strong>{nom.locationPoints}</strong> | Store
                          %:{" "}
                          <strong>
                            {nom.locationPercentage.toFixed(1)}%
                          </strong>
                        </Text>
                      </Space>
                    </div>
                  ))
                ) : (
                  <Text type="secondary">
                    No nominees found for this store.
                  </Text>
                )}
              </Card>
            ))}
          </Card>
        ))}
    </Card>
  );
};

export default WinnersHistoryPage;
