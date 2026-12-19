// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DisclosureRegistry
/// @notice Selective-disclosure anchor for VeilPay Copilot (BNB Chain
/// Privacy Hackathon, AnomaPay track).
///
/// Shielded payments hide amounts and counterparties, but businesses still
/// need receipts: payroll proof, merchant settlement, tax records. This
/// registry lets a payer anchor a *hash commitment* of a disclosure receipt
/// on BNB Chain. The receipt itself (amount, token, salt, note id) stays
/// off-chain with the auditor; anyone can verify that a presented receipt
/// matches the anchored commitment without the chain ever learning the
/// amount or the parties.
///
/// The registry stores commitments only — no amounts, no addresses of
/// counterparties, no token types.
contract DisclosureRegistry {
    /// @dev commitment => block number when anchored (0 = not anchored)
    mapping(bytes32 => uint256) public anchoredAt;

    event ReceiptAnchored(bytes32 indexed commitment, address indexed anchorer, uint256 blockNumber);

    /// @notice Anchor a disclosure-receipt commitment.
    /// @param commitment keccak256/sha256 commitment computed off-chain over
    ///        (noteId, token, amount, salt) — the same opening the shielded
    ///        note was created with.
    function anchor(bytes32 commitment) external {
        require(commitment != bytes32(0), "empty commitment");
        require(anchoredAt[commitment] == 0, "already anchored");
        anchoredAt[commitment] = block.number;
        emit ReceiptAnchored(commitment, msg.sender, block.number);
    }

    /// @notice Verify that a receipt opening matches an anchored commitment.
    /// @dev The caller supplies the revealed fields; the contract recomputes
    ///      the commitment and checks the anchor exists. Fields are used
    ///      transiently for the check and never stored.
    function verify(
        bytes32 commitment,
        string calldata noteId,
        string calldata token,
        uint256 amount,
        string calldata salt
    ) external view returns (bool) {
        if (anchoredAt[commitment] == 0) return false;
        bytes32 recomputed = sha256(
            abi.encodePacked("note|", noteId, "|", token, "|", _toString(amount), "|", salt)
        );
        return recomputed == commitment;
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
