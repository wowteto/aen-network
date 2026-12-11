// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {PassportRegistry} from "../src/PassportRegistry.sol";
import {SettlementAnchor} from "../src/SettlementAnchor.sol";
import {TestBase} from "./TestBase.sol";

contract PassportRegistryTest is TestBase {
    PassportRegistry internal registry;
    address internal issuer = address(0x1234);

    function setUp() public {
        registry = new PassportRegistry(issuer);
    }

    function testIssueAndVerifyCredential() public {
        bytes32 digest = keccak256("credential-digest");
        vm.prank(issuer);
        registry.issue(digest, keccak256("subject"), keccak256("quality"), keccak256("order"), 0);

        (bool valid, bool revoked, uint64 expiresAt) = registry.verify(digest);
        assertTrue(valid);
        assertFalse(revoked);
        assertEq(uint256(expiresAt), 0);

        vm.prank(issuer);
        registry.revoke(digest, keccak256("reason"));
        (valid, revoked, ) = registry.verify(digest);
        assertFalse(valid);
        assertTrue(revoked);
    }

    function testOnlyIssuer() public {
        vm.expectRevert();
        registry.issue(keccak256("d"), keccak256("s"), keccak256("k"), keccak256("o"), 0);
    }

    function testCannotIssueTwice() public {
        bytes32 digest = keccak256("duplicate");
        vm.prank(issuer);
        registry.issue(digest, keccak256("s"), keccak256("k"), bytes32(0), 0);
        vm.prank(issuer);
        vm.expectRevert();
        registry.issue(digest, keccak256("s"), keccak256("k"), bytes32(0), 0);
    }

    function testExpiresInFuture() public {
        bytes32 digest = keccak256("expiring");
        uint64 expires = uint64(block.timestamp + 1000);
        vm.prank(issuer);
        registry.issue(digest, keccak256("s"), keccak256("k"), bytes32(0), expires);
        (bool valid, , ) = registry.verify(digest);
        assertTrue(valid);
    }
}

contract SettlementAnchorTest is TestBase {
    SettlementAnchor internal anchor;
    address internal relayer = address(0xBEEF);

    function setUp() public {
        anchor = new SettlementAnchor(relayer);
    }

    function testAnchorsBalancedReceipt() public {
        bytes32 receiptHash = keccak256("receipt");
        vm.prank(relayer);
        anchor.anchorReceipt(
            receiptHash,
            keccak256("order"),
            keccak256("seller"),
            52000,
            5200,
            46800,
            bytes3("USD"),
            keccak256("psp-ref")
        );
        (bool exists, SettlementAnchor.Receipt memory receipt) = anchor.verifyReceipt(receiptHash);
        assertTrue(exists);
        assertEq(uint256(receipt.grossMinor), 52000);
        assertEq(uint256(receipt.netMinor), 46800);
        assertTrue(receipt.currency == bytes3("USD"));
    }

    function testRejectsUnbalancedReceipt() public {
        vm.prank(relayer);
        vm.expectRevert();
        anchor.anchorReceipt(
            keccak256("bad"),
            keccak256("order"),
            keccak256("seller"),
            52000,
            5200,
            40000,
            bytes3("USD"),
            keccak256("psp-ref")
        );
    }

    function testOnlyRelayer() public {
        vm.expectRevert();
        anchor.anchorReceipt(
            keccak256("x"), keccak256("o"), keccak256("s"), 100, 10, 90, bytes3("USD"), keccak256("r")
        );
    }

    function testNoNativeCoin() public {
        vm.deal(address(this), 1 ether);
        vm.expectRevert();
        payable(address(anchor)).transfer(1);
    }
}
